import { createWorker, OEM, PSM } from "tesseract.js";
import fs from "node:fs";
import path from "node:path";
const root = ".workflows/rxhand/";
const tests = JSON.parse(fs.readFileSync(root + "rows.json")).filter(
  (r) => r[2] === "Test",
);
const worker = await createWorker("eng", OEM.LSTM_ONLY, {
  langPath: path.resolve("public/scan"),
  cacheMethod: "none",
});
let exact = 0,
  blank = 0;
try {
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_WORD });
  for (const [name, label] of tests) {
    const result = (await worker.recognize(root + name)).data.text
      .trim()
      .toLowerCase();
    if (!result) blank++;
    if (result === label.toLowerCase()) exact++;
  }
  console.log({ total: tests.length, exact, blank });
} finally {
  await worker.terminate();
}
