import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
const db = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
);
function ok({ data, error }) {
  if (error) throw error;
  return data;
}
const storage = db.storage;
for (const name of ["medicine-packages", "medicine-tablets"]) {
  if (!ok(await storage.listBuckets()).some((x) => x.id === name))
    ok(
      await storage.createBucket(name, {
        public: false,
        allowedMimeTypes:
          name === "medicine-packages"
            ? ["image/jpeg"]
            : ["image/jpeg", "application/json"],
      }),
    );
  assert.equal(ok(await storage.getBucket(name)).public, false);
}
const source = storage.from("medical"),
  target = storage.from("medicine-packages");
const paths = new Set(
  ok(await source.list("pharmassist-v1", { limit: 500 }))
    .filter((x) => /^[a-f0-9]{64}\.jpg$/.test(x.name))
    .map((x) => "pharmassist-v1/" + x.name),
);
for (const x of ok(
  await db.from("medicine_images").select("image_storage_path"),
)) {
  assert.match(
    x.image_storage_path,
    /^(?:(?:catalogue|pharmassist-v1)\/)?[a-f0-9-]+\.jpg$/,
  );
  paths.add(x.image_storage_path);
}
const jobs = [...paths];
let count = 0;
async function copy() {
  while (jobs.length) {
    const p = jobs.pop();
    let src = await source.download(p),
      dst = await target.download(p);
    if (src.error && dst.data && !p.includes("/") && src.error.status === 404)
      continue;
    let bytes = Buffer.from(await ok(src).arrayBuffer());
    if (dst.error) {
      ok(await target.upload(p, bytes, { contentType: "image/jpeg" }));
      dst = await target.download(p);
    }
    if (!bytes.equals(Buffer.from(await ok(dst).arrayBuffer())))
      throw Error("Mismatch");
    count++;
  }
}
await Promise.all(Array.from({ length: 6 }, copy));
console.log(count, "byte-identical packages", paths.size, "paths");
