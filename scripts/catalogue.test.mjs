import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { matches, verified } from "../src/catalogue.ts";
const { records } = JSON.parse(readFileSync("public/rxnorm.json", "utf8"));
test("snapshot identifiers and names", () => {
  assert.ok(records.length > 1000);
  assert.equal(new Set(records.map(([id]) => id)).size, records.length);
  assert.ok(records.every(([id, name]) => /^\d+$/.test(id) && name.trim()));
});
test("reference search keeps strengths distinct", () => {
  assert.ok(records.some(([, n]) => matches(n, "paracetamol 500mg", true)));
  assert.ok(records.some(([, n]) => matches(n, "metformin 500 mg", true)));
  assert.equal(matches("500 mg", "50mg"), false);
  assert.equal(matches("0.5 mg", "5 mg"), false);
  assert.equal(matches("Panadol 500 mg", "PANADOL 500mg"), true);
  assert.equal(matches("Acetaminophen", "paracetamol"), false);
});
test("both product and image require review", () => {
  assert.ok(verified({ checked: true, verification_status: true }));
  for (const row of [
    {},
    { checked: true },
    { verification_status: true },
    { checked: true, verification_status: false },
  ])
    assert.equal(verified(row), false);
});
