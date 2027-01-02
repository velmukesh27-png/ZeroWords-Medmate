import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Row } from "./api";
type Store = ReturnType<SupabaseClient["storage"]["from"]>;
const count = z.number().int().min(0).max(100000);
const config = z
  .object({
    count,
    unit: z.enum(["tablets", "capsules", "units", "mL"]),
    per: z.number().int().min(1).max(10000),
    threshold: z.number().int().min(1).max(90),
    share: z.boolean(),
  })
  .strict();
const base = z.object({
  id: z.uuid(),
  version: z.number().int().nonnegative(),
  date: z.iso.date(),
  taken: z.boolean(),
});
export const stockSchema = z.discriminatedUnion("mode", [
  base.extend({ mode: z.literal("set"), settings: config }).strict(),
  base.extend({ mode: z.literal("refill"), amount: count.min(1) }).strict(),
  base.extend({ mode: z.literal("remove") }).strict(),
]);
const stored = config.extend({ since: z.iso.date(), included: z.boolean() });
const dictionary = z.record(z.uuid(), stored);
type Entry = z.infer<typeof stored>;
export const inventoryFolder = (uid: string) =>
  "inventory-v1/" + createHash("sha256").update(uid).digest("hex");
const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
function active(p: Row, date: string) {
  return p.approval_status === "approved" && p.end_date >= date;
}
export function estimate(p: Row, e: Entry, date: string) {
  const taken = Object.entries(p.reports ?? {}).filter(
    ([d, v]) =>
      d >= e.since &&
      d >= p.start_date &&
      d <= date &&
      d <= p.end_date &&
      v === "taken",
  ).length;
  const raw = e.count - e.per * (taken - Number(e.included));
  const remaining = Math.max(0, raw);
  const days = Math.floor(remaining / e.per);
  const first = p.start_date > date ? p.start_date : date;
  const scheduled = Math.max(
    0,
    1 +
      (Date.parse(p.end_date) - Date.parse(first)) / 86400000 -
      Number(first === date && ["taken", "missed"].includes(p.reports?.[date])),
  );
  const shortage = days < scheduled;
  const level =
    scheduled === 0
      ? "complete"
      : !shortage
        ? "covered"
        : days === 0
          ? "empty"
          : days <= e.threshold
            ? "low"
            : "ok";
  return { ...e, remaining, days, scheduled, level, recount: raw < 0 };
}
async function read(store: Store, user: string) {
  const folder = inventoryFolder(user);
  const list = await store.list(folder, {
    limit: 5,
    sortBy: { column: "name", order: "desc" },
  });
  if (list.error) throw list.error;
  const names = list.data
    .map((x) => x.name)
    .filter((n) => /^\d{12}\.json$/.test(n));
  const version = Number(names[0]?.slice(0, 12) ?? 0);
  let items: Record<string, Entry> = {};
  if (version) {
    const file = await store.download(folder + "/" + names[0]);
    if (file.error || !file.data) throw Error("Missing stock");
    items = dictionary.parse(JSON.parse(await file.data.text()));
  }
  return { folder, items, version, names };
}
export async function saveStock(
  store: Store,
  user: string,
  state: Row,
  input: z.infer<typeof stockSchema>,
) {
  if (state.role !== "patient" || state.uid !== user)
    throw Error("Patient only");
  const date = today();
  const p = state.plans.find(
    (x: Row) => x.id === input.id && x.patient_id === user && active(x, date),
  );
  if (!p) throw Error("Unavailable plan");
  const { folder, items, version, names } = await read(store, user);
  const taken = p.reports?.[date] === "taken";
  if (version !== input.version || date !== input.date || taken !== input.taken)
    throw Error("Stale");
  for (const key of Object.keys(items))
    if (!state.plans.some((x: Row) => x.id === key && active(x, date)))
      delete items[key];
  const old = items[p.id];
  if (input.mode === "remove") delete items[p.id];
  else if (input.mode === "set")
    items[p.id] = { ...input.settings, since: date, included: taken };
  else {
    if (!old) throw Error("Missing");
    const current = estimate(p, old, date);
    if (current.recount) throw Error("Recount");
    items[p.id] = {
      ...old,
      count: count.parse(current.remaining + input.amount),
      since: date,
      included: taken,
    };
  }
  // Immutable revision keys make simultaneous writes to the same version conflict.
  const path = folder + "/" + String(version + 1).padStart(12, "0") + ".json";
  const saved = await store.upload(path, Buffer.from(JSON.stringify(items)), {
    upsert: false,
    contentType: "application/json",
    cacheControl: "0",
  });
  if (saved.error) throw saved.error;
  if (names.length)
    await store.remove(names.map((n) => folder + "/" + n)).catch(() => {});
}
export async function attachStock(
  client: SupabaseClient,
  user: string,
  state: Row,
) {
  if (!["patient", "caregiver"].includes(state.role)) return;
  const date = today(),
    store = client.storage.from("medical");
  if (state.role === "patient") {
    const { items, version } = await read(store, user);
    const stock: Row = {};
    for (const p of state.plans)
      if (p.patient_id === user && active(p, date) && items[p.id])
        stock[p.id] = estimate(p, items[p.id], date);
    state.inventory = { version, date, stock };
    return;
  }
  state.refills = [];
  if (!state.links?.some((l: Row) => l.notify)) return;
  const relationships = await client
    .from("caregiver_relationships")
    .select("patient_id")
    .eq("caregiver_id", user)
    .eq("permissions", "notify")
    .is("revoked_at", null);
  if (relationships.error) throw relationships.error;
  const ids = new Set(relationships.data.map((x) => x.patient_id));
  for (const owner of ids) {
    const plans = state.plans.filter(
      (p: Row) => p.patient_id === owner && active(p, date),
    );
    if (!plans.length) continue;
    const { items } = await read(store, owner);
    for (const p of plans) {
      const e = items[p.id];
      if (!e?.share) continue;
      const { level, days } = estimate(p, e, date);
      if (level === "low" || level === "empty")
        state.refills.push({ id: p.id, level, days });
    }
  }
}
