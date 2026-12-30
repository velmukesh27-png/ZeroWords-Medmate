export type Box = { x0: number; y0: number; x1: number; y1: number };
export type Region = {
  text: string;
  confidence: number;
  bbox: Box;
  pass: string;
  words?: [string, number, number][];
  numberHint?: { value: string; checked: boolean };
};
const directions =
  /\b(stop|stopped|avoid|hold|omit|allergic|allergies|allergy|discontinue|discontinued|cancel|do not|not to|no longer)\b/i;
const signal =
  /\b(?:tabs?|tablets?|caps?|capsules?|syrup|syp|inhaler|drops?|inj|injection|ointment|susp|suspension|neb|syr|mdi|cream|gel|powder|lotion|solution|spray|lozenges?|sachets?|respules?|biscuits?|ointment|granules?|suppositor(?:y|ies))\b|\d\s*(?:mg|ml|mcg|iu|gm)\b/i;
const ignored =
  /\b(fictional|unknown test item|demonstration only|do not use for treatment|sample prescription|test only)\b/i;
const nonDrug = new Set(
  "name date address patient clinic medical medicine hospital consult doctor treatment review with after before daily morning night evening total days take once twice three care advice health diagnosis check follow followup general history tests repeat report test normal continue blood only dose time weight pressure next visit plan pain food water day oral tablet tablets syrup injection capsule capsules drops cream inhaler hospital emergency".split(
    " ",
  ),
);
export function buildNames(products: string[]) {
  const names = new Set<string>();
  for (const brand of products) {
    const word = brand.toLowerCase().match(/^[a-z]{4,}\b/)?.[0];
    if (word && !nonDrug.has(word)) names.add(word);
  }
  return [...names];
}
export function referenceNames(
  rows: readonly (readonly [string, string, string, string, ...unknown[]])[],
) {
  return buildNames(rows.flatMap((r) => [r[0], ...r[3].split(" + ")]));
}
export function overlap(a: Box, b: Box) {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0),
    h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return (
    w > 0 &&
    h > 0 &&
    w * h >
      0.55 *
        Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0))
  );
}
export function detect(rows: Region[], names: Set<string>) {
  const warnings = rows.filter(
    (r) => directions.test(r.text) || ignored.test(r.text),
  );
  const unique: Region[] = [];
  for (const r of rows) {
    const t = r.text.trim().toLowerCase();
    if (
      !t ||
      unique.some(
        (x) => x.text.trim().toLowerCase() === t && overlap(r.bbox, x.bbox),
      )
    )
      continue;
    unique.push(r);
  }
  return unique
    .sort((a, b) => a.bbox.y0 - b.bbox.y0 || a.bbox.x0 - b.bbox.x0)
    .map((r) => {
      const words = r.text.toLowerCase().match(/\b[a-z]{4,}\b/g) || [];
      const matches = words.filter((w) => names.has(w));
      const flagged = warnings.some((w) => overlap(r.bbox, w.bbox) || w === r);
      const reason = ignored.test(r.text)
        ? "Excluded heading"
        : flagged
          ? "Check warning or conflicting text"
          : matches.length
            ? "Catalogue word"
            : signal.test(r.text)
              ? "Possible form or strength"
              : "Other text";
      return {
        ...r,
        reason,
        matches,
        candidate: !flagged && (matches.length > 0 || signal.test(r.text)),
      };
    });
}
