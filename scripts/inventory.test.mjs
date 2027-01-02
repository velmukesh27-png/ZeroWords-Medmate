import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  estimate,
  attachStock,
  saveStock,
  stockSchema,
} from "../src/inventory-server.ts";
const day = (n = 0) =>
  new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10);
const date = day(),
  id = randomUUID(),
  uid = randomUUID();
const plan = {
  id,
  patient_id: uid,
  approval_status: "approved",
  start_date: day(-4),
  end_date: day(9),
};
const settings = {
  count: 8,
  unit: "tablets",
  per: 2,
  threshold: 3,
  share: true,
};
const first = { mode: "set", date, id, settings, taken: false, version: 0 };
const actor = { uid, role: "patient", plans: [plan] };
function fixture() {
  const files = new Map();
  const store = {
    async upload(path, b, o) {
      if (files.has(path) || o.upsert !== false) return { error: "exists" };
      files.set(path, b);
      return {};
    },
    async list(folder) {
      return {
        data: [...files.keys()]
          .filter((k) => k.startsWith(folder + "/"))
          .sort()
          .reverse()
          .map((k) => ({ name: k.split("/").at(-1) })),
      };
    },
    async download(path) {
      return { data: new Blob([files.get(path)]) };
    },
    async remove(paths) {
      paths.forEach((p) => files.delete(p));
    },
  };
  const db = {
    storage: { from: () => store },
    from(table) {
      assert.equal(table, "caregiver_relationships");
      return this;
    },
    select() {
      return this;
    },
    eq() {
      return this;
    },
    is() {
      return { data: [{ patient_id: uid }] };
    },
  };
  const view = async (s = actor) => {
    const r = { ...s };
    await attachStock(db, s.uid, r);
    return r;
  };
  return { view, store, files };
}
test("Only Taken since the count reduces inventory, including corrected and early reports", () => {
  const e = { ...settings, since: date, included: false };
  const reports = { [day(-1)]: "taken", [date]: "taken" };
  const take = estimate({ ...plan, reports }, e, date);
  assert.equal(take.remaining, 6);
  assert.equal(take.days, 3);
  assert.equal(take.level, "low");
  assert.equal(
    estimate({ ...plan, reports }, { ...e, included: true }, date).remaining,
    8,
  );
  reports[date] = "missed";
  assert.equal(estimate({ ...plan, reports }, e, date).remaining, 8);
  assert.equal(
    estimate({ ...plan, reports }, { ...e, included: true }, date).remaining,
    10,
  );
  assert.equal(estimate({ ...plan, reports: null }, e, date).level, "ok");
});
test("Supply rounds down, stops at zero and respects the approved end date", () => {
  const e = { ...settings, since: date, included: false, count: 1 };
  assert.equal(estimate(plan, e, date).level, "empty");
  assert.equal(
    estimate({ ...plan, end_date: date }, { ...e, count: 2 }, date).level,
    "covered",
  );
  const x = estimate(
    { ...plan, reports: { [date]: "taken" }, end_date: date },
    e,
    date,
  );
  assert.equal(x.remaining, 0);
  assert.equal(x.recount, true);
  assert.equal(x.level, "complete");
  assert.equal(estimate({ ...plan, start_date: day(5) }, e, date).scheduled, 5);
});
test("Invalid quantities, other patients, non-patients, stale reports and expired plans fail", async () => {
  const { store } = fixture();
  for (const bad of [
    { count: -1 },
    { per: 0 },
    { count: 0.5 },
    { threshold: 0 },
    { unit: "mg" },
  ])
    assert.equal(
      stockSchema.safeParse({ ...first, settings: { ...settings, ...bad } })
        .success,
      false,
    );
  for (const s of [
    { role: "caregiver" },
    { uid: randomUUID() },
    { plans: [{ ...plan, end_date: day(-1) }] },
    { plans: [{ ...plan, approval_status: "superseded" }] },
    { plans: [{ ...plan, reports: { [date]: "taken" } }] },
  ])
    await assert.rejects(saveStock(store, uid, { ...actor, ...s }, first));
});
test("Refill writes conflict safely, survive refresh, isolate users and can be removed", async () => {
  const { view, store, files } = fixture();
  await saveStock(store, uid, actor, first);
  const refill = {
    id,
    mode: "refill",
    amount: 7,
    version: 1,
    date,
    taken: false,
  };
  const results = await Promise.allSettled(
    [1, 2].map(() => saveStock(store, uid, actor, refill)),
  );
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal((await view()).inventory.stock[id].remaining, 15);
  assert.deepEqual(
    (await view({ ...actor, uid: randomUUID() })).inventory.stock,
    {},
  );
  await assert.rejects(saveStock(store, uid, actor, refill));
  await saveStock(store, uid, actor, { ...refill, version: 2, mode: "remove" });
  assert.deepEqual((await view()).inventory.stock, {});
  assert.equal(files.size, 1);
});
test("Caregiver sees only a limited low-stock warning with both consents", async () => {
  const { view, store } = fixture();
  const carer = {
    role: "caregiver",
    uid: randomUUID(),
    plans: [plan],
    links: [{ notify: true }],
  };
  await saveStock(store, uid, actor, {
    ...first,
    settings: { ...settings, count: 2, share: false },
  });
  assert.deepEqual((await view(carer)).refills, []);
  await saveStock(store, uid, actor, {
    ...first,
    version: 1,
    settings: { ...settings, count: 2 },
  });
  assert.deepEqual(
    (await view({ ...carer, links: [{ notify: false }] })).refills,
    [],
  );
  const result = await view(carer);
  assert.equal(result.inventory, undefined);
  assert.deepEqual(result.refills, [{ id, level: "low", days: 1 }]);
  assert.deepEqual((await view({ ...carer, plans: [] })).refills, []);
  await saveStock(store, uid, actor, {
    mode: "refill",
    id,
    amount: 20,
    version: 2,
    date,
    taken: false,
  });
  assert.deepEqual((await view(carer)).refills, []);
});
