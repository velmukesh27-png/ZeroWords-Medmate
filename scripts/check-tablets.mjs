import { createClient } from "@supabase/supabase-js";
import { changeTablet, mediaKey, signMedia } from "../src/tablet-server.ts";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import sharp from "sharp";
const db = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
);
const id = randomUUID(),
  m = {
    id,
    photo: id + ".jpg",
    brand_name: "Synthetic test " + id,
    generic_name: "Test",
    dosage_form: "tablet",
    strength: "fictional",
    verification_status: true,
    checked: true,
  };
const admin = { role: "administrator", library: [m] },
  staff = { ...admin, role: "pharmacist" };
const { photo, ...fields } = m;
const plan = {
  ...fields,
  image_storage_path: photo,
  approval_status: "approved",
};
const k = mediaKey(m),
  store = db.storage.from("medicine-tablets");
const jpg = async (background) =>
  "data:image/jpeg;base64," +
  (
    await sharp({ create: { width: 50, height: 50, channels: 3, background } })
      .jpeg()
      .toBuffer()
  ).toString("base64");
const d = {
  id,
  front: await jpg("red"),
  back: await jpg("blue"),
  credit: "Synthetic QA",
};
try {
  await assert.rejects(changeTablet(db, staff, "u", d));
  await changeTablet(db, admin, "u", d);
  await signMedia(db, staff);
  const version = m.tablet.version;
  await signMedia(db, { plans: [plan] });
  assert(!plan.url);
  await assert.rejects(changeTablet(db, staff, "u", { id, version }));
  await assert.rejects(
    changeTablet(db, staff, "v", { id, version: randomUUID() }),
  );
  await changeTablet(db, staff, "v", { id, version });
  const other = { ...plan, strength: "different" },
    revoked = { ...plan, approval_status: "revoked" };
  await signMedia(db, { plans: [plan, other, revoked] });
  assert(!other.url && !revoked.url);
  for (const url of [plan.url, plan.backUrl]) {
    assert(url.includes("/medicine-tablets/"));
    assert((await fetch(url)).ok);
  }
  console.log(
    "PASS pending isolation, reviewer, version, strength, revoked, both signed photos",
  );
} finally {
  const files = ["pending/" + k + ".json", "approved/" + k + ".json"];
  for (const v of (await store.list(k)).data || [])
    for (const side of ["front", "back"])
      files.push(k + "/" + v.name + "/" + side + ".jpg");
  const { error } = await store.remove(files);
  if (error) throw error;
  console.log("Removed temporary test objects", files.length);
}
