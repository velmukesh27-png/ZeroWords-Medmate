import tailwind from "@tailwindcss/vite";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
// Build the standalone eSpeak worker's data bundle without unrelated dictionaries.
import { createRequire } from "node:module";
import { dirname } from "node:path";
const root =
  dirname(
    createRequire(import.meta.url).resolve("@echogarden/espeak-ng-emscripten"),
  ) + "/";
const output = "public/voices/";
mkdirSync(output, { recursive: true });
const data = readFileSync(root + "espeak-ng.data");
const parts: Buffer[] = [];
let length = 0;
const engine = readFileSync(root + "espeak-ng.js", "utf8").replace(
  /\{filename:"([^"]+)",start:(\d+),end:(\d+)\}/g,
  (_, path, start, end) => {
    const offset = length;
    if (!path.endsWith("_dict") || /\/(en|hi|kn|ml|ta|te)_dict$/.test(path)) {
      parts.push(data.subarray(Number(start), Number(end)));
      length += Number(end) - Number(start);
    }
    return JSON.stringify({ filename: path, start: offset, end: length });
  },
);
if (!length || !engine.includes("remote_package_size:" + data.length))
  throw Error("Unexpected voice archive");
writeFileSync(
  output + "espeak-ng.js",
  "// MedMate six-language data index. GPL-3.0. See COPYING and README.md.\n" +
    engine.replace(
      "remote_package_size:" + data.length,
      "remote_package_size:" + length,
    ),
);
writeFileSync(output + "espeak-ng.data", Buffer.concat(parts));
for (const file of ["COPYING", "README.md"])
  copyFileSync(root + file, output + file);
export default { plugins: [tailwind()] };

// Serve all recognition assets locally. No medical images go to an OCR provider.
const resolveScan = createRequire(import.meta.url);
const tess = resolveScan.resolve("tesseract.js");
const scanRoot = dirname(dirname(tess));
const coreRoot = dirname(createRequire(tess).resolve("tesseract.js-core"));
const languageRoot = dirname(resolveScan.resolve("@tesseract.js-data/eng"));
mkdirSync("public/scan", { recursive: true });
for (const file of ["worker.min.js", "worker.min.js.LICENSE.txt"])
  copyFileSync(scanRoot + "/dist/" + file, "public/scan/" + file);
for (const variant of ["", "simd-", "relaxedsimd-"]) {
  const file = "tesseract-core-" + variant + "lstm.wasm.js";
  copyFileSync(coreRoot + "/" + file, "public/scan/" + file);
}
copyFileSync(coreRoot + "/LICENSE", "public/scan/LICENSE.txt");
copyFileSync(
  languageRoot + "/4.0.0_best_int/eng.traineddata.gz",
  "public/scan/eng.traineddata.gz",
);
