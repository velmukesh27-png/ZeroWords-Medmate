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
import { filterIndia, relatedPackage } from "../src/india.ts";
const india = JSON.parse(readFileSync("public/india-brands.json", "utf8"));
test("India snapshot keeps provenance and ingredient fields", () => {
  assert.equal(india.licence, "CC BY 4.0");
  assert.equal(
    new Set(india.brands.map((b) => b.url)).size,
    india.brands.length,
  );
  assert.ok(
    india.brands.every(
      (b) =>
        b.ingredients.length &&
        b.url.startsWith("https://medicinenutri.com/medicine/"),
    ),
  );
  assert.ok(
    filterIndia(india.brands, "paracetamol 650mg", "Tablet").some(
      (b) => b.brand === "Dolo 650",
    ),
  );
  assert.ok(
    !filterIndia(india.brands, "paracetamol 65mg", "Tablet").some(
      (b) => b.brand === "Dolo 650",
    ),
  );
  assert.ok(
    filterIndia(india.brands, "cipla", "Inhaler").some(
      (b) => b.brand === "Asthalin Inhaler",
    ),
  );
});
test("photo cross-references reject different strengths, forms and dataset versions", () => {
  const item = {
    source: "https://commons.wikimedia.org/wiki/File:Cipla_inhaler.jpg",
    brand_name: "Asthalin",
    strength: "100 mcg/dose",
    manufacturer: "Cipla",
    generic_name: "Salbutamol",
    dosage_form: "CFC-free inhaler",
  };
  const row = india.brands.find((b) => b.brand === "Asthalin Inhaler");
  assert.equal(relatedPackage(row, [item], india.version), item);
  assert.equal(relatedPackage(row, [item], "new"), undefined);
  assert.equal(
    relatedPackage(row, [{ ...item, strength: "200 mcg/dose" }], india.version),
    undefined,
  );
  assert.equal(
    relatedPackage({ ...row, form: "Tablet" }, [item], india.version),
    undefined,
  );
  assert.equal(
    relatedPackage(
      india.brands.find((b) => b.brand === "Welset 500"),
      [{ brand_name: "Welset-650" }],
      india.version,
    ),
    undefined,
  );
});
