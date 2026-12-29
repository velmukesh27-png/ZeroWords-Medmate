import { createWorker, OEM, PSM } from "tesseract.js";
import fs from "node:fs";
import path from "node:path";
const dir = ".workflows/india-local/";
const results = [];
let next = 0;
async function run() {
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    langPath: path.resolve("public/scan"),
    cacheMethod: "none",
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    while (next < 100) {
      const i = next++;
      results[i] = (await worker.recognize(dir + i + ".png")).data.text.split(
        "\n",
      );
      if (i % 10 === 0) console.log(i);
    }
  } finally {
    await worker.terminate();
  }
}
await Promise.all([run(), run()]);
fs.writeFileSync(dir + "tesseract.json", JSON.stringify(results));
