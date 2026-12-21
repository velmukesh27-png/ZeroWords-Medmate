import fs from "node:fs/promises";
const response = await fetch(
  "https://rxnav.nlm.nih.gov/REST/allconcepts.json?tty=SCD",
  { signal: AbortSignal.timeout(120000) },
);
if (!response.ok) throw Error("RxNorm download failed");
const rows = (await response.json()).minConceptGroup.minConcept;
if (
  rows.length < 1000 ||
  rows.some((r) => r.tty !== "SCD" || !/^\d+$/.test(r.rxcui) || !r.name?.trim())
)
  throw Error("Unexpected RxNorm response");
const records = rows
  .map((r) => [r.rxcui, r.name])
  .sort((a, b) => a[1].localeCompare(b[1], "en"));
if (new Set(records.map((r) => r[0])).size !== records.length)
  throw Error("Duplicate codes");
await fs.writeFile(
  "public/rxnorm.json",
  JSON.stringify({ fetched: new Date().toISOString().slice(0, 10), records }),
);
console.log(records.length, "clinical drug concepts");
