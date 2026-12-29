import fs from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
const db = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
);
const bucket = "india-catalogue",
  bytes = fs.readFileSync(".workflows/products.json.gz");
const digest = createHash("sha256").update(bytes).digest("hex");
const file = digest + ".bin";
function ok({ data, error }) {
  if (error) throw error;
  return data;
}
if (!ok(await db.storage.listBuckets()).some((b) => b.id === bucket))
  ok(await db.storage.createBucket(bucket, { public: false }));
assert.equal(ok(await db.storage.getBucket(bucket)).public, false);
const store = db.storage.from(bucket);
if (!ok(await store.list("", { search: file })).some((x) => x.name === file))
  ok(
    await store.upload(file, bytes, {
      contentType: "application/octet-stream",
      upsert: false,
    }),
  );
assert(
  bytes.equals(Buffer.from(await ok(await store.download(file)).arrayBuffer())),
);
console.log("Verified private snapshot", digest);
