import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { matches, missingDetails, verified } from "../src/catalogue.ts";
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
import { chennai } from "../src/chennai-data.ts";
test("Chennai gallery contains unique, traceable original selections", () => {
  const photos = chennai.flatMap((g) => g.photos);
  assert.equal(chennai.length, 53);
  assert.equal(new Set(chennai.map((g) => g.label)).size, 53);
  assert.equal(photos.length, 105);
  for (const key of ["object", "hash", "id"])
    assert.equal(new Set(photos.map((p) => p[key])).size, 105);
  assert.ok(
    photos.every(
      (p) => /^IMG\d{6}$/.test(p.object) && /^[a-f0-9]{64}$/.test(p.hash),
    ),
  );
  assert.equal(chennai.filter((g) => g.product).length, 53);
  const pan = chennai.find((g) => g.label === "Pan-D");
  assert.equal(pan.photos.length, 1);
  assert.equal(pan.product[2], "");
  assert.equal(new Set(chennai.map((g) => g.product[0])).size, 53);
  for (const {
    product: [brand_name, generic_name, strength, dosage_form, manufacturer],
    photos,
  } of chennai) {
    const row = {
      brand_name,
      generic_name,
      strength,
      dosage_form,
      manufacturer,
      photo: "pharmassist-v1/" + photos[0].hash + ".jpg",
    };
    assert.equal(
      missingDetails(row).length,
      [brand_name, generic_name, strength, dosage_form, manufacturer].filter(
        (v) => !v,
      ).length,
    );
    assert.ok(missingDetails({ ...row, strength: null }).includes("strength"));
    assert.ok(!verified(row));
  }
});
test("only an exact, sourced Indian brand variant links to a review record", () => {
  const row = india.brands.find((b) => b.brand === "Dolo 650");
  const item = {
    source: "https://doi.org/10.17632/zbnhmbbymd.1",
    manufacturer: "Micro Labs",
    brand_name: "Dolo-650",
    strength: "650 mg",
    generic_name: "Paracetamol",
    dosage_form: "Tablet",
  };
  assert.equal(relatedPackage(row, [item], india.version), item);
  for (const diff of [
    { manufacturer: "Other" },
    { strength: "500 mg" },
    { dosage_form: "Capsule" },
    { source: "" },
  ])
    assert.equal(
      relatedPackage(row, [{ ...item, ...diff }], india.version),
      undefined,
    );
  assert.equal(verified(item), false);
});

import { assess, linesFromPage } from "../src/scan.ts";
const pack = {
  brand_name: "Dolo-650",
  generic_name: "Paracetamol",
  strength: "650 mg",
  checked: true,
  verification_status: true,
};
test("only an unambiguous verified package can enter the draft", () => {
  const check = (text, items = [pack], confidence = 95) =>
    assess({ text, confidence }, items).eligible;
  assert.equal(check("Dolo 650mg"), pack);
  for (const name of [
    "Dolo 650",
    "Dolo 650 500 mg",
    "STOP Dolo 650mg",
    "Paracetamol 650 mg",
    "Dolo 650 mg + Other",
    "Dolo 650 mcg",
    "Dolo 650 mg 5 mg",
    "XDOLO 650mg",
  ])
    assert.equal(check(name), undefined, name);
  assert.equal(check("Dolo 650mg", [pack], 35), undefined);
  assert.equal(check("Dolo 650mg", [pack, pack]), undefined);
  for (const field of ["checked", "verification_status"])
    assert.equal(check("Dolo 650mg", [{ ...pack, [field]: false }]), undefined);
});
test("recognition preserves unknown and duplicate lines", () => {
  const rows = linesFromPage({ text: "Dolo 650 mg\n\n???\nDolo 650 mg" });
  assert.equal(rows.length, 3);
  assert.ok(assess(rows[1], [pack]).warnings.length);
});
import { splitScan } from "../src/scan.ts";
test("separate headings, sample noise and warnings from medicine candidates", () => {
  const rows = linesFromPage({
    text: "FICTIONAL TEST ONLY\nDolo 650 mg\nMontair 5 mg\nAllegra 180 mg\nUnknown Test Item\nDO NOT USE FOR TREATMENT\nFICTIONAL LINE ONLY\nMystery 15 mg\nStop Dolo 650 mg",
  });
  const result = splitScan(
    rows,
    chennai.map(({ product: [brand_name, generic_name, strength] }) => ({
      brand_name,
      generic_name,
      strength,
    })),
  );
  assert.deepEqual(
    result.medicines.map((l) => l.text),
    ["Dolo 650 mg", "Montair 5 mg", "Allegra 180 mg"],
  );
  assert.equal(result.other.length, 4);
  assert.equal(result.uncertain.length, 2);
});
test("handwriting can never select a package", () => {
  assert.equal(
    assess({ text: "Dolo 650 mg", confidence: null, handwritten: true }, [pack])
      .eligible,
    undefined,
  );
});
import { detect, buildNames } from "../src/medicine-lines.ts";
test("layout separates headings, preserves repeated rows, merges duplicate passes", () => {
  const names = new Set(
    buildNames(["Dolo 650 Tablet", "Montair Tablet", "Health Centre"]),
  );
  const row = (text, y0, pass = "6") => ({
    text,
    pass,
    confidence: 85,
    bbox: { x0: 10, x1: 200, y0, y1: y0 + 12 },
  });
  const rows = [
    row("Dolo 650 mg", 45),
    row("Dolo 650 mg", 20),
    row("Dolo 650 mg", 21, "11"),
    row("Health Centre", 2),
    row("Unknown test item", 80),
    row("Do not use for treatment", 100),
    row("Fictional test only", 120),
    row("Montair", 140),
  ];
  const found = detect(rows, names);
  assert.deepEqual(
    found.filter((x) => x.candidate).map((x) => x.bbox.y0),
    [20, 45, 140],
  );
  assert.equal(found.length, 7);
  assert.equal(
    detect(
      [row("STOP Dolo 650 mg", 30), row("Dolo 650 mg", 30, "11")],
      names,
    ).some((r) => r.candidate),
    false,
  );
  assert.deepEqual(detect([], names), []);
});

import { detectBill } from "../src/bills.ts";
test("Bill text never converts totals, returns or supplies into medicines", () => {
  const rows = [
    "Patient: Alex 123",
    "TOTAL 100 200",
    "Returned Tab Alex 10mg",
    "Glucometer strips 50 200",
    "Tab Metformin 500mg 10 20",
    "Cap Qxyz 10mg 10 100",
    "Dolo 650 10 50",
  ].map((text) => ({ text, confidence: 90 }));
  const found = detectBill(
    rows,
    new Set(["alex", "total", "metformin", "dolo", "glucometer"]),
  ).filter((r) => r.candidate);
  assert.deepEqual(
    found.map((r) => r.matches),
    [["metformin"], [], ["dolo"]],
  );
});

import { fields } from "../src/bills.ts";
test("Separate equipment from medicine packaging and preserve printed units", () => {
  const rows = [
    "5 Glucometer strips (50) STe2 12/27 1 899.60 899.00",
    "Tab Metformin 500mg 2 strips 45.00",
    "4 Insulin Glargine 100IU/ml pen IG55 06/27 1 845.00",
    "Refund Glucometer strips (50)",
  ].map((text) => ({ text, confidence: 91 }));
  const found = detectBill(rows, new Set(["metformin", "insulin"]));
  assert.deepEqual(
    found.map((r) => [r.candidate, r.supply]),
    [
      [false, true],
      [true, false],
      [true, false],
      [false, false],
    ],
  );
  assert.equal(fields(rows[0].text).name, "Glucometer strips (50)");
  assert.deepEqual(fields(rows[2].text), {
    name: "Insulin Glargine",
    form: "pen",
    strength: "100IU/ml",
  });
  for (const s of [
    "Tab Demo 4@mg",
    "Tab Demo 500/20mg",
    "Tab Demo 10mg + 20mg",
    "Tab Demo 2 strips 10 50.00",
    "Tab Demo 10.00",
  ])
    assert.equal(fields(s).strength, "");
});

import { photoMatch, exactReference } from "../src/bill-match.ts";
test("A bill photo requires a unique verified identity and complete manufacturer", () => {
  const m = {
    brand_name: "Dolo-650",
    strength: "650 mg",
    dosage_form: "Tablet",
    manufacturer: "Micro Labs",
    generic_name: "Paracetamol",
    checked: true,
    verification_status: true,
  };
  const d = {
    name: "Dolo",
    strength: "650mg",
    form: "Tab",
    maker: "Micro Labs",
  };
  assert.equal(photoMatch(d, [m]), m);
  for (const patch of [
    { name: "Paracetamol" },
    { maker: "" },
    { maker: "Micro" },
    { strength: "65mg" },
    { form: "capsule" },
    { name: "Dolo SR" },
  ])
    assert.equal(photoMatch({ ...d, ...patch }, [m]), undefined);
  for (const list of [
    [m, m],
    [{ ...m, checked: false }],
    [{ ...m, verification_status: false }],
  ])
    assert.equal(photoMatch(d, list), undefined);
});
test("Exact catalogue matching rejects partial, combination, modified release and duplicate products", () => {
  const d = {
    name: "Example",
    strength: "5 mg",
    form: "Tab",
    maker: "Demo Ltd",
  };
  const row = [
    "Example 5mg Tablet",
    "Demo Ltd",
    "tablet",
    "Ingredient 5mg",
    11,
  ];
  assert.equal(exactReference(d, [row]), row);
  for (const rows of [
    [row, row],
    [["Example 5mg Tablet SR", ...row.slice(1)]],
    [[...row.slice(0, 3), "Other 10mg + Ingredient 5mg", 22]],
    [[row[0], "Demo", ...row.slice(2)]],
  ])
    assert.equal(exactReference(d, rows), undefined);
});

import { reviewNumber } from "../src/number-review.ts";
test("Digit review never replaces decimals, ratios, or ambiguous combinations with a partial number", () => {
  const image = { width: 10, height: 10, data: new Uint8Array(100) };
  for (const [text, value] of [
    ["Tab Demo 0.25mg", "0.25mg"],
    ["Syr Demo 100mg/5ml", "100mg/5ml"],
    ["Tab Demo 10mg + 50mg", undefined],
    ["Tab Demo 4@mg", undefined],
    ["Qty 10 450.00", undefined],
  ]) {
    const r = reviewNumber(
      {
        text,
        words: [[text.split(" ").at(-1), 0, 10]],
        bbox: { x0: 0, x1: 10, y0: 0, y1: 10 },
      },
      image,
    );
    assert.equal(r?.value, value);
  }
});

test("Bill manufacturer extraction requires a unique printed maker and avoids marketing data", () => {
  const makers = ["Test Labs", "Other Ltd"];
  const read = (text) =>
    detectBill([{ text, confidence: 99 }], new Set(), makers)[0].maker;
  assert.equal(read("Tab Demo 10mg | TEST LABS | 25"), "Test Labs");
  assert.equal(read("Tab Demo 10mg Mfg by Other Ltd"), "Other Ltd");
  for (const t of [
    "Tab Demo 10mg",
    "Tab Demo 10mg | Test Labs | Other Ltd",
    "Tab Demo | Marketed by Test Labs",
    "Patient | Test Labs",
    "Tab Demo | Test",
    "Tab Demo | Unknown Labs",
  ])
    assert.equal(read(t), undefined);
  const item = detectBill(
    [{ text: "ITEM MFR/MKT" }, { text: "Tab Demo 10mg | Test Labs" }],
    new Set(),
    makers,
  )[1];
  assert.equal(item.maker, undefined);
  assert.ok(item.makerNote);
});
test("Wrapped rows keep manufacturer hints separate from verified product fields", () => {
  const lines = detectBill(
    [
      {
        text: "EXAMPLE TEST 30049 A1 03/27",
        bbox: { x0: 0, x1: 190, y0: 0, y1: 12 },
        words: [
          ["EXAMPLE", 0, 45],
          ["TEST", 55, 78],
          ["30049", 100, 130],
        ],
      },
      {
        text: "400MG TABLET LABS 094",
        bbox: { x0: 0, x1: 155, y0: 14, y1: 26 },
        words: [
          ["400MG", 0, 24],
          ["TABLET", 26, 48],
          ["LABS", 55, 80],
          ["094", 102, 125],
        ],
      },
    ],
    new Set(),
    ["Test Labs"],
  );
  assert.equal(lines.length, 1);
  assert.equal(lines[0].maker, undefined);
  assert.match(lines[0].makerNote, /TEST LABS/);
  assert.equal(lines[0].productText, "EXAMPLE 400MG TABLET");
});
