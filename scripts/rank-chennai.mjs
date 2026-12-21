import fs from "node:fs";
import sharp from "sharp";
import assert from "node:assert/strict";
const dir = ".workflows/chennai/";
const files = JSON.parse(fs.readFileSync(dir + "files.json"));
const rows = fs
  .readFileSync(dir + "metadata.csv", "utf8")
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((x) => x.split(","));
const map = new Map(rows.map((x) => [x[1], x]));
assert.equal(map.size, 4997);
assert.equal(new Set(files.map((f) => f.hash)).size, 4997);
for (const f of files) {
  const [id, , label, type] = map.get(f.name);
  assert.equal(f.type, type.toLowerCase());
  assert.equal(f.label, label);
  f.object = id;
}
const raw = files.filter((x) => x.type === "raw");
assert.equal(raw.length, 2050);
const groups = Object.groupBy(raw, (f) => f.label);
const labels = Object.keys(groups).sort();
assert.equal(labels.length, 53);
let i = 0;
await Promise.all(
  Array.from({ length: 5 }, async () => {
    while (i < raw.length) {
      const f = raw[i++];
      const pixels = await sharp(dir + f.hash + ".jpg", { failOn: "error" })
        .rotate()
        .resize(220, 180, { fit: "fill" })
        .greyscale()
        .raw()
        .toBuffer();
      let score = 0;
      for (let j = 0; j < pixels.length - 220; j++)
        score += Math.min(
          60,
          Math.abs(pixels[j] - pixels[j + 1]) +
            Math.abs(pixels[j] - pixels[j + 220]),
        );
      f.score = score;
    }
  }),
);
const all = labels.map((k) => groups[k].sort((a, b) => b.score - a.score));
fs.writeFileSync(dir + "groups.json", JSON.stringify(all));
console.log(raw.length, "decoded", labels.length, "groups");
