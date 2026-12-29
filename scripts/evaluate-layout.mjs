import { detect, buildNames, referenceNames } from "../src/medicine-lines.ts";
import fs from "node:fs";
import { gunzipSync } from "node:zlib";
const names = new Set([
  ...referenceNames(
    JSON.parse(gunzipSync(fs.readFileSync(".workflows/products.json.gz"))),
  ),
  ...buildNames(
    JSON.parse(fs.readFileSync("public/india-brands.json")).brands.map(
      (r) => r.brand,
    ),
  ),
]);
const root = ".workflows/india-local/";
const groups = { layout: [], extracted: [], originalFiltered: [] };
for (let i = 0; i < 100; i++) {
  const rows = JSON.parse(fs.readFileSync(root + "layout-" + i + ".json"));
  const all = detect(rows, names);
  groups.layout.push(all.map((r) => r.text));
  groups.extracted.push(all.filter((r) => r.candidate).map((r) => r.text));
  groups.originalFiltered.push(
    detect(
      rows.filter((r) => r.pass === "6"),
      names,
    )
      .filter((r) => r.candidate)
      .map((r) => r.text),
  );
}
for (const [name, results] of Object.entries(groups)) {
  fs.writeFileSync(root + name + ".json", JSON.stringify(results));
  console.log(name, results.flat().length);
}
