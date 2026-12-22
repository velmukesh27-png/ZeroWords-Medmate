// Offline retrieval baseline. Dataset labels are noisy, and different shots can show the same physical strip.
import fs from "node:fs";
import sharp from "sharp";
import assert from "node:assert/strict";
import { chennai } from "../src/chennai-data.ts";
const dir = ".workflows/chennai/";
const raw = JSON.parse(fs.readFileSync(dir + "files.json")).filter(
  (f) => f.type === "raw",
);
assert.equal(raw.length, 2050);
const labels = new Map(chennai.map((g) => [g.photos[0].hash, g.label]));
const refs = raw.filter((f) => labels.has(f.hash));
assert.equal(refs.length, 53);
async function describe(f) {
  const pixels = await sharp(dir + f.hash + ".jpg")
    .resize(96, 96, { fit: "cover" })
    .extract({ left: 16, top: 16, width: 64, height: 64 })
    .toColourspace("srgb")
    .removeAlpha()
    .raw()
    .toBuffer();
  const bins = new Float32Array(512);
  for (let j = 0; j < pixels.length; j += 3)
    bins[
      (pixels[j] >> 5) * 64 + (pixels[j + 1] >> 5) * 8 + (pixels[j + 2] >> 5)
    ]++;
  return bins.map(Math.sqrt);
}
for (const f of refs) f.vec = await describe(f);
const tests = [],
  extra = [];
for (const g of chennai) {
  const pool = raw
    .filter((f) => f.label === g.label && !labels.has(f.hash))
    .sort((a, b) => a.hash.localeCompare(b.hash));
  const cut = Math.min(7, Math.floor(pool.length / 2));
  extra.push(...pool.slice(0, cut));
  tests.push(...pool.slice(cut));
}
for (const f of extra) f.vec = await describe(f);
refs.push(...extra);
console.log("References", refs.length);
let next = 0,
  first = 0,
  three = 0;
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (next < tests.length) {
      const f = tests[next++],
        v = await describe(f);
      const scores = new Map();
      for (const r of refs) {
        let s = 0;
        for (let j = 0; j < v.length; j++) s += v[j] * r.vec[j];
        scores.set(r.label, Math.max(s, scores.get(r.label) || 0));
      }
      const top = Array.from(scores, ([label, score]) => ({ label, score }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);
      first += Number(top[0].label === f.label);
      three += Number(top.some((r) => r.label === f.label));
    }
  }),
);
console.log({ queries: tests.length, first, three });
