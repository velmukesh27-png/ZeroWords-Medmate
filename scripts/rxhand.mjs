import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import assert from "node:assert/strict";
const base = ".workflows/rxhand/";
const rows = JSON.parse(fs.readFileSync(base + "rows.json")).sort((a, b) =>
  a[1].localeCompare(b[1], "en"),
);
assert.equal(rows.length, 5578);
const db = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
);
function check({ data, error }) {
  if (error) throw error;
  return data;
}
const bucket = "rxhandbd";
if (!check(await db.storage.listBuckets()).some((b) => b.id === bucket))
  check(
    await db.storage.createBucket(bucket, {
      public: false,
      allowedMimeTypes: ["application/json", "image/webp"],
    }),
  );
assert.equal(check(await db.storage.getBucket(bucket)).public, false);
const store = db.storage.from(bucket);
async function save(file, bytes, contentType) {
  const r = await store.upload("v3/" + file, bytes, {
    contentType,
    upsert: false,
  });
  if (r.error && !/exist|duplicate/i.test(r.error.message)) throw r.error;
  const copy = check(await store.download("v3/" + file));
  if (!bytes.equals(Buffer.from(await copy.arrayBuffer()))) throw Error(file);
}
let start = 0;
async function worker() {
  while (start < rows.length) {
    const i = start;
    start += 64;
    const inputs = [];
    for (const [name] of rows.slice(i, i + 64)) {
      const n = inputs.length;
      inputs.push({
        input: await sharp(base + name)
          .resize(160, 160, { fit: "contain", background: "white" })
          .toBuffer(),
        left: (n % 8) * 160,
        top: Math.floor(n / 8) * 160,
      });
    }
    const data = await sharp({
      create: { width: 1280, height: 1280, channels: 3, background: "white" },
    })
      .composite(inputs)
      .webp({ quality: 87 })
      .toBuffer();
    await save(i / 64 + ".webp", data, "image/webp");
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
await save("index.json", Buffer.from(JSON.stringify(rows)), "application/json");
console.log(
  rows.length,
  "images",
  new Set(rows.map((r) => r[1])).size,
  "labels",
  Math.ceil(rows.length / 64),
  "verified sheets",
);
