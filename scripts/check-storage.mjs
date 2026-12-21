import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import sharp from "sharp";
const e = process.env;
const cloud = createClient(e.VITE_SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});
const bucket = cloud.storage.from("medical");
assert.equal((await cloud.storage.getBucket("medical")).data?.public, false);
const { data, error } = await cloud
  .from("medicine_images")
  .select("image_storage_path,medicines(brand_name)")
  .like("image_storage_path", "catalogue/%");
assert.ifError(error);
const paths = data.map((x) => x.image_storage_path);
assert.equal(new Set(paths).size, paths.length);
for (const name of [
  "Diabetmin",
  "Panadol",
  "Welset-650",
  "Fincover",
  "Asthalin",
  "Trancyp 10",
  "Electral",
])
  assert.ok(data.some((r) => r.medicines?.brand_name === name));
for (let i = 0; i < paths.length; i += 100) {
  const files = await bucket.createSignedUrls(paths.slice(i, i + 100), 90);
  assert.ifError(files.error);
  for (const path of paths.slice(i, i + 100)) {
    const url = files.data.find((f) => f.path === path)?.signedUrl;
    assert.ok(url);
    const r = await fetch(url);
    assert.ok(r.ok);
    await sharp(Buffer.from(await r.arrayBuffer()))
      .resize(32)
      .toBuffer();
  }
}
console.log(paths.length, "catalogue images linked, private and readable");
