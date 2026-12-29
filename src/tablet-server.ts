import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
type Row = Record<string, any>;
export function mediaKey(m: Row) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        m.photo || m.image_storage_path,
        m.brand_name,
        m.generic_name,
        m.strength,
        m.dosage_form,
      ]),
    )
    .digest("hex");
}
async function photo(data: string) {
  const buf = await sharp(Buffer.from(data.split(",")[1], "base64"), {
    limitInputPixels: 16000000,
  })
    .rotate()
    .resize(1100, 1100, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "white" })
    .jpeg({ quality: 90 })
    .toBuffer();
  return buf;
}
export async function changeTablet(
  db: SupabaseClient,
  actor: Row,
  user: string,
  d: Row,
) {
  const m = actor.library?.find((x: Row) => x.id === d.id);
  if (
    !m?.photo ||
    !m.checked ||
    !m.verification_status ||
    m.manufacturer === "MedMate QA" ||
    actor.role !== (d.front ? "administrator" : "pharmacist")
  )
    throw Error();
  const k = mediaKey(m),
    store = db.storage.from("medicine-tablets");
  async function put(path: string, body: Buffer | string) {
    const { error } = await store.upload(path, body, {
      contentType: path.endsWith(".jpg") ? "image/jpeg" : "application/json",
      upsert: false,
    });
    if (error) throw error;
  }
  if (d.front) {
    const version = randomUUID(),
      prefix = k + "/" + version;
    const front = await photo(d.front),
      back = await photo(d.back);
    if (front.equals(back)) throw Error();
    await put(prefix + "/front.jpg", front);
    await put(prefix + "/back.jpg", back);
    await put(
      "pending/" + k + ".json",
      JSON.stringify({
        id: m.id,
        version,
        credit: d.credit,
        by: user,
        at: new Date(),
      }),
    );
  } else {
    const { data } = await store.download("pending/" + k + ".json");
    if (!data) throw Error();
    const meta = JSON.parse(await data.text());
    if (meta.id !== m.id || meta.version !== d.version || meta.by === user)
      throw Error();
    if (d.reject) {
      const { error } = await store.remove(["pending/" + k + ".json"]);
      if (error) throw error;
      return;
    }
    await put(
      "approved/" + k + ".json",
      JSON.stringify({ ...meta, reviewer: user, reviewed: new Date() }),
    );
  }
}
export async function signMedia(db: SupabaseClient, state: Row) {
  async function sign(bucket: string, rows: Row[], field: string) {
    const paths = [
      ...new Set<string>(rows.map((x) => x[field]).filter(Boolean)),
    ];
    const urls = new Map<string, string>();
    for (let i = 0; i < paths.length; i += 80) {
      const { data } = await db.storage
        .from(bucket)
        .createSignedUrls(paths.slice(i, i + 80), 600);
      for (const f of data || [])
        if (f.path && f.signedUrl && !f.error) urls.set(f.path, f.signedUrl);
    }
    for (const row of rows) row.url = urls.get(row[field]);
  }
  const library: Row[] = state.library || [],
    plans: Row[] = state.plans || [];
  await Promise.all([
    sign("medical", state.queue || [], "path"),
    sign("medicine-packages", library, "photo"),
  ]);
  const store = db.storage.from("medicine-tablets");
  for (const p of plans) {
    delete p.url;
    delete p.backUrl;
    delete p.attribution;
  }
  const candidates = [
    ...library.filter((m) => m.checked && m.verification_status && m.photo),
    ...plans.filter(
      (m) => m.image_storage_path && m.approval_status === "approved",
    ),
  ];
  if (!candidates.length) return;
  async function list(folder: string) {
    const names = new Set<string>();
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await store.list(folder, { limit: 500, offset });
      if (error) return new Set<string>();
      for (const item of data) names.add(item.name);
      if (data.length < 500) return names;
    }
  }
  const [approved, pending] = await Promise.all([
    list("approved"),
    library.length ? list("pending") : new Set<string>(),
  ]);
  const images: Row[] = [],
    attach: (() => void)[] = [];
  await Promise.all(
    candidates.map(async (m) => {
      const k = mediaKey(m),
        file = k + ".json",
        published = approved.has(file);
      if (!published && (!m.photo || !pending.has(file))) return;
      const { data } = await store.download(
        (published ? "approved/" : "pending/") + file,
      );
      if (!data) return;
      const meta = JSON.parse(await data.text());
      if (m.photo && m.id !== meta.id) return;
      const prefix = k + "/" + meta.version;
      const front: Row = { path: prefix + "/front.jpg" },
        back: Row = { path: prefix + "/back.jpg" };
      images.push(front, back);
      attach.push(() => {
        if (!front.url || !back.url) return;
        if (m.photo)
          m.tablet = {
            front: front.url,
            back: back.url,
            version: meta.version,
            credit: meta.credit,
            published,
          };
        else if (published)
          Object.assign(m, {
            url: front.url,
            backUrl: back.url,
            attribution: meta.credit,
          });
      });
    }),
  );
  await sign("medicine-tablets", images, "path");
  attach.forEach((f) => f());
}
