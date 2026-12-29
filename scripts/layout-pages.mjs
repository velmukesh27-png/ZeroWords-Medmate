import { createWorker, OEM, PSM } from "tesseract.js";
import fs from "node:fs";
import path from "node:path";
const root = ".workflows/india-local/";
let next = 0;
async function scan() {
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    langPath: path.resolve("public/scan"),
    cacheMethod: "none",
  });
  try {
    while (next < 100) {
      const i = next++;
      const rows = [];
      for (const psm of [PSM.SINGLE_BLOCK, PSM.SPARSE_TEXT]) {
        await worker.setParameters({ tessedit_pageseg_mode: psm });
        const { data } = await worker.recognize(
          root + i + ".png",
          {},
          { blocks: true, text: true },
        );
        for (const block of data.blocks || [])
          for (const p of block.paragraphs)
            for (const l of p.lines)
              rows.push({
                text: l.text.trim(),
                confidence: l.confidence,
                bbox: l.bbox,
                pass: psm,
              });
      }
      fs.writeFileSync(root + "layout-" + i + ".json", JSON.stringify(rows));
    }
  } finally {
    await worker.terminate();
  }
}
await Promise.all([scan(), scan()]);
