import { buildIndex } from "../src/india-server.ts";
import { fields, detectBill } from "../src/bills.ts";
import { reviewNumber } from "../src/number-review.ts";
import { createWorker, OEM, PSM } from "tesseract.js";
import sharp from "sharp";
import fs from "node:fs";
import { gunzipSync } from "node:zlib";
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
      '<svg width="1440" height="550" xmlns="http://www.w3.org/2000/svg"><rect width="920" height="550" fill="white"/>' +
      rows
        .map(
          ([brand, maker], i) =>
            '<text x="35" y="' +
            (45 + 50 * i) +
            '" font-family="Arial" font-size="26">' +
            brand +
            " | " +
            maker.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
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
      search.makers,
    );
    for (const [i, [brand, maker, , , id]] of rows.entries()) {
      const line = lines.find(
        (l) => l.candidate && Math.abs(l.bbox.y1 - (45 + i * 50)) < 18,
      );
      let old, exact;
      if (line) {
        const d = fields(line.productText || line.text);
        old = search([d.name, d.strength].join(" "), "", 0).items[0]?.[4];
        const strength =
          reviewNumber(line, { ...pixels.info, data: pixels.data })?.value ||
          "";
        exact = search([d.name, strength].join(" "), "", 0, {
          ...d,
          strength,
          maker: line.maker || "",
        }).exact?.[4];
      }
      results.push({ id, old, exact, read: line?.maker, expected: maker });
    }
  }
} finally {
  await worker.terminate();
}
console.log(
  "read",
  results.filter((x) => x.read).length,
  "correct",
  results.filter((x) => x.read === x.expected).length,
);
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
  ".workflows/maker-id.csv",
  "id,firstSearchResult,strictWithExtractedMaker,manufacturerMatch\n" +
    results
      .map((r) =>
        [
          r.id,
          r.old,
          r.exact,
          r.read ? (r.read === r.expected ? "correct" : "wrong") : "blank",
        ].join(","),
      )
      .join("\n"),
);
