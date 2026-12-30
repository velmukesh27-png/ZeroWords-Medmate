import sharp from "sharp";
import { reviewNumber } from "../src/number-review.ts";
import fs from "node:fs";
import { buildIndex } from "../src/india-server.ts";
import { buildNames } from "../src/medicine-lines.ts";
import { fields, detectBill } from "../src/bills.ts";
const index = buildIndex(fs.readFileSync(".workflows/products.json.gz"));
const names = new Set([
  ...index.names,
  ...buildNames(
    JSON.parse(fs.readFileSync("public/india-brands.json")).brands.map(
      (x) => x.brand,
    ),
  ),
]);
const mixed = process.argv.includes("--mixed");
const fresh = mixed || process.argv.includes("--fresh");
const root = mixed
    ? ".workflows/mixed/"
    : fresh
      ? ".workflows/fresh/"
      : ".workflows/bills/",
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
  "model,page,condition,items,raw,fullDescriptions,matchedNames,suggestedNames,autoName,withUnit,autoNameAndUnit,stripLabels,stripHits,drafts,nameAndAnyUnit,revisedCorrect,revisedAny,visualCorrect,visualAny",
];
for (const model of fresh ? ["default"] : ["source", "default", "fast"]) {
  const pages =
    model === "source"
      ? labels.map((x) => x.document.split("\n").map((text) => ({ text })))
      : read(model);
  if (pages.length !== 104 || labels.length !== 104) throw Error();
  const counts = [];
  for (const [i, page] of pages.entries()) {
    const targets = labels[i].label.line_items
      .filter((x) => x.category === "pharmacy")
      .map((x) => norm(x.description));
    const all = detectBill(page, names);
    const rows = all.filter((x) => x.candidate);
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
    const drafts = rows.map((x) => fields(x.text));
    const first = (t) =>
      t
        .replace(
          /^(?:tabs?|tablets?|caps?|capsules?|inj|injection|syp|syr|syrup|inhaler|lozenges)\s+/,
          "",
        )
        .match(/[a-z]+/)?.[0];
    const same = (t, d) => first(t) === norm(d.name).match(/[a-z]+/)?.[0];
    const amount = (t) =>
      t
        .match(
          /\b\d+(?:\.\d+)?\s*(?:mg|ml|g|gm|mcg|iu)(?:\s*\/\s*(?:\d+\s*)?(?:ml|mg|g))?\b/,
        )?.[0]
        .replace(/\s/g, "");
    const units = targets.filter(amount);
    const strips = labels[i].label.line_items.filter((x) =>
      /glucometer strips/i.test(x.description),
    ).length;
    const pixels = await sharp(root + i + ".jpg")
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const revised = rows.map((x, k) => {
      const n = reviewNumber(x, { ...pixels.info, data: pixels.data });
      return { ...drafts[k], strength: n?.value || "", checked: n?.checked };
    });
    const row = [
      targets.length,
      raw,
      full,
      hits,
      suggestions.length,
      score(targets, drafts, same),
      units.length,
      score(
        units,
        drafts,
        (t, d) =>
          same(t, d) && amount(t) === norm(d.strength).replace(/\s/g, ""),
      ),
      strips,
      Math.min(
        strips,
        all.filter((x) => x.supply && /glucometer strips/i.test(x.text)).length,
      ),
      drafts.length,
      score(units, drafts, (t, d) => same(t, d) && !!d.strength),
      ...[revised, revised.filter((d) => d.checked)].flatMap((ds) => [
        score(
          units,
          ds,
          (t, d) =>
            same(t, d) && amount(t) === norm(d.strength).replace(/\s/g, ""),
        ),
        score(units, ds, (t, d) => same(t, d) && !!d.strength),
      ]),
    ];
    csv.push([model, i, i % 2 ? "degraded" : "clean", ...row].join(","));
    counts.push(row);
  }
  for (const cond of [0, 1, 2])
    console.log(
      model,
      ["clean", "degraded", "combined"][cond],
      counts
        .filter((_, i) => cond === 2 || i % 2 === cond)
        .reduce((a, b) => a.map((n, i) => n + b[i])),
    );
}
fs.writeFileSync(root + "numbers.csv", csv.join("\n") + "\n");
