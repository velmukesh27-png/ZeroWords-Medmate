import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import sharp from "sharp";
import { chennai } from "../src/chennai-data.ts";
const root = ".workflows/chennai/";
const source_url = "https://doi.org/10.17632/zbnhmbbymd.1";
const licence = "CC BY 4.0 https://creativecommons.org/licenses/by/4.0/";
const credit =
  "KAPILESH N, Tharaka P, EESHA C, Rekha D, Bhargavi R (2026). Pharmassist Dataset v1, Mendeley Data. " +
  source_url +
  " · " +
  licence +
  " · Resized, re-encoded and oriented for display.";
const uuid = (k) =>
  createHash("sha256")
    .update(source_url + ":" + k)
    .digest("hex")
    .slice(0, 32)
    .replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12})$/, "$1-$2-8$3-a$4-$5");
const project = process.argv[2];
assert.ok(
  project &&
    process.env.VITE_SUPABASE_URL === "https://" + project + ".supabase.co",
);
const db = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const ok = ({ data, error }) => {
  if (error) throw Error(error.message);
  return data;
};
const bucket = db.storage.from("medical");
assert.equal(ok(await db.storage.getBucket("medical")).public, false);
const rows = JSON.parse(await readFile(root + "files.json", "utf8"));
const all = chennai.flatMap((g) =>
  g.photos.map((p) => ({ ...p, label: g.label })),
);
assert.equal(new Set(all.map((p) => p.hash)).size, 105);
const prefix = "pharmassist-v1";
const existing = new Set(
  ok(await bucket.list(prefix, { limit: 200 })).map((x) => x.name),
);
let i = 0,
  total = 0;
await Promise.all(
  Array.from({ length: 5 }, async () => {
    while (i < all.length) {
      const p = all[i++],
        name = p.hash + ".jpg";
      assert.ok(
        rows.some(
          (r) =>
            r.hash === p.hash &&
            r.id === p.id &&
            r.type === "raw" &&
            r.label === p.label,
        ),
      );
      const original = await readFile(root + name);
      assert.equal(createHash("sha256").update(original).digest("hex"), p.hash);
      const bytes = await sharp(original)
        .rotate(p.rotation || undefined)
        .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 88 })
        .toBuffer();
      if (!existing.has(name))
        ok(
          await bucket.upload(prefix + "/" + name, bytes, {
            contentType: "image/jpeg",
            upsert: false,
          }),
        );
      total += bytes.length;
    }
  }),
);
console.log("Stored", all.length, total, "bytes");
for (let pos = 0; pos < all.length; pos += 80) {
  const paths = all
    .slice(pos, pos + 80)
    .map((p) => prefix + "/" + p.hash + ".jpg");
  const urls = ok(await bucket.createSignedUrls(paths, 600));
  let k = 0;
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (k < paths.length) {
        const path = paths[k++],
          url = urls.find((x) => x.path === path)?.signedUrl;
        assert.ok(url);
        const response = await fetch(url, {
          signal: AbortSignal.timeout(25000),
        });
        assert.equal(response.status, 200);
        await sharp(Buffer.from(await response.arrayBuffer()))
          .resize(40)
          .toBuffer();
      }
    }),
  );
}
console.log("Decoded all private images");
async function insert(table, records) {
  const old = ok(
    await db
      .from(table)
      .select("*")
      .in(
        "id",
        records.map((x) => x.id),
      ),
  );
  for (const row of old) {
    const expected = records.find((x) => x.id === row.id);
    for (const [key, value] of Object.entries(expected))
      assert.equal(row[key], value);
  }
  const add = records.filter((x) => !old.some((y) => y.id === x.id));
  if (add.length) ok(await db.from(table).insert(add));
  console.log(table, add.length, "new");
}
const source = uuid("source");
await insert("dataset_sources", [
  {
    id: source,
    dataset_name: "Pharmassist Dataset v1 · Chennai",
    source_url,
    licence,
    attribution: credit,
  },
]);
const packs = chennai;
assert.equal(packs.length, 53);
assert.equal(new Set(packs.map((g) => g.product[0])).size, 53);
await insert(
  "medicines",
  packs.map((g) => {
    const [brand_name, generic_name, strength, dosage_form, manufacturer] =
      g.product;
    return {
      id: uuid("package" + g.photos[0].hash),
      brand_name,
      generic_name: generic_name || null,
      strength: strength || null,
      dosage_form: dosage_form || null,
      reference_source: source,
      ...(manufacturer ? { manufacturer } : {}),
    };
  }),
);
await insert(
  "medicine_images",
  packs.map(({ photos: [p] }) => ({
    id: uuid("image" + p.hash),
    medicine_id: uuid("package" + p.hash),
    image_storage_path: prefix + "/" + p.hash + ".jpg",
    image_source: source_url,
    licence,
    attribution: p.object + " · " + credit,
  })),
);
const saved = ok(
  await db
    .from("medicines")
    .select(
      "id,verification_status,medicine_images(verification_status,image_storage_path)",
    )
    .eq("reference_source", source),
);
assert.equal(saved.length, packs.length);
assert.ok(
  packs.every(
    ({ photos: [p] }) =>
      saved.find((m) => m.id === uuid("package" + p.hash))?.medicine_images
        ?.image_storage_path ===
      prefix + "/" + p.hash + ".jpg",
  ),
);
console.log(
  "Linked",
  saved.length,
  "both approved",
  saved.filter(
    (m) => m.verification_status && m.medicine_images.verification_status,
  ).length,
);
