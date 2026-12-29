import assert from "node:assert/strict";
import fs from "node:fs";
import { buildIndex } from "../src/india-server.ts";
const bytes = fs.readFileSync(".workflows/products.json.gz");
assert.throws(() => buildIndex(bytes.subarray(1)));
const find = buildIndex(bytes);
for (const [q, expected] of [
  ["Dolo 650", "Dolo 650 Tablet"],
  ["PAN 20", "PAN 20 Tablet"],
  ["Pan-D", "Pan-D Capsule PR"],
]) {
  const x = find(q, "", 0);
  console.log(q, x.count, x.items[0]?.[0]);
  assert.equal(x.items[0][0], expected);
}
assert.equal(find("Dolo 65", "", 0).count, 0);
assert.equal(
  find("Cetzine", "tablet", 0).items.every((x) => x[2] === "tablet"),
  true,
);
for (const n of ["Meftal 250 Tablet", "Meftal 250mg Tablet DT"])
  assert(find("Meftal 250", "", 0).items.some((x) => x[0] === n));
const a = find("metformin 500mg", "tablet", 0),
  b = find("metformin 500mg", "tablet", 24);
assert.equal(a.items.length, 24);
assert.equal(new Set(a.items.concat(b.items).map((x) => x[4])).size, 48);
console.log(
  "Passed integrity, ranking, strength, variants, filter and pagination checks",
);
