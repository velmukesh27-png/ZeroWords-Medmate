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
