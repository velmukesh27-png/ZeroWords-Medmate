import fs from "node:fs";
import { buildIndex } from "../src/india-server.ts";
import { buildNames } from "../src/medicine-lines.ts";
import { detectBill } from "../src/bills.ts";
const index = buildIndex(fs.readFileSync(".workflows/products.json.gz"));
const names = new Set([
  ...index.names,
  ...buildNames(
    JSON.parse(fs.readFileSync("public/india-brands.json")).brands.map(
      (x) => x.brand,
    ),
  ),
]);
const root = ".workflows/bills/",
  read = (k) => JSON.parse(fs.readFileSync(root + k + ".json")),
  labels = read("labels");
const norm = (s) =>
  s
    .toLowerCase()
    .replace(/([a-z])\./g, "$1")
    .replace(/\s+/g, " ")
    .trim();
function score(targets, rows, test) {
  let left = rows.slice(),
    n = 0;
  for (const t of targets) {
    const k = left.findIndex((r) => test(t, r));
    if (k >= 0) {
      n++;
      left.splice(k, 1);
    }
  }
  return n;
}
let csv = [
  "model,page,condition,items,raw,fullDescriptions,matchedNames,suggestedNames",
];
for (const model of ["source", "default", "fast"]) {
  const pages =
    model === "source"
      ? labels.map((x) => x.document.split("\n").map((text) => ({ text })))
      : read(model);
  if (pages.length !== 104 || labels.length !== 104) throw Error();
  const counts = pages.map((page, i) => {
    const targets = labels[i].label.line_items
      .filter((x) => x.category === "pharmacy")
      .map((x) => norm(x.description));
    const rows = detectBill(page, names).filter((x) => x.candidate);
    const suggestions = rows.flatMap((x) => x.matches);
    const raw = score(targets, page, (t, r) =>
      (" " + norm(r.text) + " ").includes(" " + t + " "),
    );
    const full = score(targets, rows, (t, r) =>
      (" " + norm(r.text) + " ").includes(" " + t + " "),
    );
    const hits = score(
      targets,
      suggestions,
      (t, w) =>
        t
          .replace(
            /^(?:tabs?|tablets?|caps?|capsules?|inj|injection|syp|syr|syrup|inhaler|lozenges)\s+/,
            "",
          )
          .match(/[a-z]+/)?.[0] === w,
    );
    const row = [targets.length, raw, full, hits, suggestions.length];
    csv.push([model, i, i % 2 ? "degraded" : "clean", ...row].join(","));
    return row;
  });
  for (const cond of [0, 1, 2])
    console.log(
      model,
      ["clean", "degraded", "combined"][cond],
      counts
        .filter((_, i) => cond === 2 || i % 2 === cond)
        .reduce((a, b) => a.map((n, i) => n + b[i])),
    );
}
fs.writeFileSync(root + "results.csv", csv.join("\n") + "\n");
