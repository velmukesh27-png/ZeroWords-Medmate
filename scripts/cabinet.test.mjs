import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { cabinet } from "../src/cabinet-server.ts";
export function fakeBucket() {
  const files = new Map();
  return {
    files,
    async upload(path, buf, options) {
      if (files.has(path) || options.upsert !== false)
        return { error: "duplicate" };
      files.set(path, buf);
      return {};
    },
    async list(prefix) {
      return {
        data: [...files.keys()]
          .filter((k) => k.startsWith(prefix + "/"))
          .map((p) => ({
            name: p.split("/").pop(),
            created_at: new Date().toISOString(),
          })),
      };
    },
    async download(p) {
      return files.has(p)
        ? { data: new Blob([files.get(p)]) }
        : { error: "missing" };
    },
    async move(old, key) {
      if (!files.has(old) || files.has(key)) return { error: "missing" };
      files.set(key, files.get(old));
      files.delete(old);
      return {};
    },
    async remove(paths) {
      paths.forEach((p) => files.delete(p));
      return {};
    },
    async createSignedUrls(paths, ttl) {
      assert.equal(ttl, 300);
      return {
        data: paths.map((path) => ({
          path,
          signedUrl:
            "data:image/jpeg;base64," + files.get(path).toString("base64"),
        })),
      };
    },
  };
}
test("Cabinet isolates patient data, authorizes one photo, rejects expired and revoked invitations", async () => {
  const store = fakeBucket();
  const patient = (action = "cabinet", input = {}) =>
    cabinet(store, "owner", "patient", action, input);
  const invite = () => patient("cabinetInvite", { confirmed: true });
  const bytes = await sharp({
    create: { width: 30, height: 40, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  const photo = {
    kind: "package",
    image: "data:image/png;base64," + bytes.toString("base64"),
    confirmed: true,
  };
  const send = (token) =>
    cabinet(store, "helper", "caregiver", "cabinetSend", { ...photo, token });
  await assert.rejects(cabinet(store, "helper", "caregiver", "cabinet", {}));
  await assert.rejects(patient("cabinetDelete", { file: "../file.jpg" }));
  await assert.rejects(patient("cabinetAdd", { ...photo, confirmed: false }));
  await assert.rejects(
    patient("cabinetAdd", { ...photo, image: "data:image/jpeg;base64,AA==" }),
  );
  await patient("cabinetAdd", { ...photo, kind: "prescription" });
  const cancelled = await invite();
  await patient("cabinetCancel", { id: cancelled.id });
  await assert.rejects(send(cancelled.token));
  const expired = await invite();
  const key = [...store.files.keys()].find((k) => k.includes(expired.id));
  store.files.set(key, Buffer.from('{"expires":1}'));
  await assert.rejects(send(expired.token));
  const { token } = await invite();
  await assert.rejects(patient("cabinetSend", { ...photo, token }));
  const attempts = await Promise.allSettled([send(token), send(token)]);
  assert.equal(attempts.filter((x) => x.status === "fulfilled").length, 1);
  await assert.rejects(send(token));
  const { items } = await patient();
  assert.equal(items.length, 2);
  assert.ok(items.some((x) => x.file.startsWith("package-helper-")));
  assert.ok(items.some((x) => x.file.startsWith("prescription-self-")));
  assert.equal(
    (await cabinet(store, "other", "patient", "cabinet", {})).items.length,
    0,
  );
  await cabinet(store, "other", "patient", "cabinetDelete", {
    file: items[0].file,
  });
  assert.equal((await patient()).items.length, 2);
  await patient("cabinetDelete", { file: items[0].file });
  assert.equal((await patient()).items.length, 1);
});
