import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import assert from "node:assert/strict";
const base = ".workflows/nlm/";
const db = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
);
function check({ data, error }) {
  if (error) throw error;
  return data;
}
const bucket = "nlm-reference";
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
  const r = await store.upload("archive1/" + file, bytes, {
    contentType,
    upsert: false,
  });
  if (r.error && !/exist|duplicate/i.test(r.error.message)) throw r.error;
  const copy = check(await store.download("archive1/" + file));
  if (!bytes.equals(Buffer.from(await copy.arrayBuffer()))) throw Error(file);
}
const read = (f) => fs.readFileSync(base + f);
const rows = JSON.parse(read("index.json"));
assert.equal(rows.length, 4332);
let next = 0;
async function worker() {
  while (next < Math.ceil(rows.length / 64)) {
    const file = next++ + ".webp";
    await save(file, read(file), "image/webp");
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
await save("index.json", read("index.json"), "application/json");
console.log("Verified", next, "sheets", rows.length, "records");
