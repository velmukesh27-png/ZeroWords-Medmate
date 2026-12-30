import { createWorker, OEM, PSM } from "tesseract.js";
import fs from "node:fs";
import path from "node:path";
const root = process.argv.includes("--mixed")
  ? ".workflows/mixed/"
  : process.argv.includes("--fresh")
    ? ".workflows/fresh/"
    : ".workflows/bills/";
const model = process.argv[2] || "default";
const results = [];
let next = 0;
async function run() {
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    langPath: path.resolve(model === "default" ? "public/scan" : root + model),
    cacheMethod: "none",
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    while (next < 104) {
      const i = next++;
      const { data } = await worker.recognize(
        root + i + ".jpg",
        {},
        { blocks: true, text: true },
      );
      results[i] = data.blocks.flatMap((b) =>
        b.paragraphs.flatMap((p) =>
          p.lines.map((l) => ({
            text: l.text.trim(),
            confidence: l.confidence,
            bbox: l.bbox,
            words: l.words.map((w) => [w.text, w.bbox.x0, w.bbox.x1]),
          })),
        ),
      );
    }
  } finally {
    await worker.terminate();
  }
}
await Promise.all([run(), run()]);
fs.writeFileSync(root + model + ".json", JSON.stringify(results));
console.log(model, results.length);
