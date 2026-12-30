import { buildIndex } from "../src/india-server.ts";
import { photoMatch } from "../src/bill-match.ts";
import { chennai } from "../src/chennai-data.ts";
import { fields, detectBill } from "../src/bills.ts";
import { reviewNumber } from "../src/number-review.ts";
import { createWorker, OEM, PSM } from "tesseract.js";
import sharp from "sharp";
import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const bytes = fs.readFileSync(".workflows/products.json.gz");
const search = buildIndex(bytes),
  names = new Set(search.names);
const eligible = JSON.parse(gunzipSync(bytes)).filter(
  ([brand, , form, ingredient]) =>
    /^[a-z]{4,} \d+mg (tablet|capsule)$/i.test(brand) &&
    !ingredient.includes("+") &&
    ["tablet", "capsule"].includes(form),
);
const worker = await createWorker("eng", OEM.LSTM_ONLY, {
  langPath: "public/scan",
  cacheMethod: "none",
});
const results = [];
try {
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
  for (let page = 0; page < 10; page++) {
    const rows = Array.from(
      { length: 10 },
      (_, j) =>
        eligible[Math.floor(((page * 10 + j + 0.5) * eligible.length) / 100)],
    );
    const svg =
      '<svg width="920" height="550" xmlns="http://www.w3.org/2000/svg"><rect width="920" height="550" fill="white"/>' +
      rows
        .map(
          ([brand], i) =>
            '<text x="35" y="' +
            (45 + 50 * i) +
            '" font-family="Arial" font-size="26">' +
            brand +
            " | 10 | 100.00</text>",
        )
        .join("") +
      "</svg>";
    const buf = await sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer();
    const { data } = await worker.recognize(
      buf,
      {},
      { blocks: true, text: true },
    );
    const pixels = await sharp(buf)
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const lines = detectBill(
      data.blocks.flatMap((b) =>
        b.paragraphs.flatMap((p) =>
          p.lines.map((l) => ({
            ...l,
            words: l.words.map((w) => [w.text, w.bbox.x0, w.bbox.x1]),
          })),
        ),
      ),
      names,
    );
    for (const [i, [brand, maker, , , id]] of rows.entries()) {
      const line = lines.find(
        (l) => l.candidate && Math.abs(l.bbox.y1 - (45 + i * 50)) < 18,
      );
      let old, exact;
      if (line) {
        const d = fields(line.text);
        old = search([d.name, d.strength].join(" "), "", 0).items[0]?.[4];
        const strength =
          reviewNumber(line, { ...pixels.info, data: pixels.data })?.value ||
          "";
        exact = search([d.name, strength].join(" "), "", 0, {
          ...d,
          strength,
          maker,
        }).exact?.[4];
      }
      results.push({ id, old, exact });
    }
  }
} finally {
  await worker.terminate();
}
for (const k of ["old", "exact"])
  console.log(
    k,
    "correct",
    results.filter((x) => x.id === x[k]).length,
    "wrong",
    results.filter((x) => x[k] && x[k] !== x.id).length,
    "abstained",
    results.filter((x) => !x[k]).length,
  );
fs.writeFileSync(
  ".workflows/bill-id.csv",
  "id,firstSearchResult,strictWithMaker\n" +
    results.map((r) => [r.id, r.old, r.exact].join(",")).join("\n"),
);
const library = chennai
  .filter((g) => g.product?.length === 5 && g.product.every(Boolean))
  .map((g) => {
    const [brand_name, generic_name, strength, dosage_form, manufacturer] =
      g.product;
    return {
      brand_name,
      generic_name,
      strength,
      dosage_form,
      manufacturer,
      photo: "pharmassist-v1/" + g.photos[0].hash + ".jpg",
      checked: true,
      verification_status: true,
    };
  });
let photos = 0;
for (const m of library) {
  const d = {
    name: m.brand_name,
    strength: m.strength,
    form: m.dosage_form,
    maker: m.manufacturer,
  };
  assert.equal(photoMatch({ ...d, maker: "" }, library), undefined);
  assert.equal(photoMatch({ ...d, strength: "99999mg" }, library), undefined);
  assert.equal(photoMatch(d, [{ ...m, checked: false }]), undefined);
  const found = photoMatch(d, library);
  if (!found) continue;
  assert.equal(found, m);
  const bytes = fs.readFileSync(".workflows/chennai/" + m.photo.split("/")[1]);
  assert.equal(
    createHash("sha256").update(bytes).digest("hex") + ".jpg",
    m.photo.split("/")[1],
  );
  await sharp(bytes).metadata();
  photos++;
}
console.log("Offline photo fixtures", photos, "of", library.length);
