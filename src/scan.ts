import { verified } from "./catalogue.ts";
type Package = Record<string, any>;
export type ScanLine = { text: string; confidence: number | null };
export function linesFromPage(page: {
  text: string;
  blocks?:
    | null
    | { paragraphs: { lines: { text: string; confidence: number }[] }[] }[];
}): ScanLine[] {
  const lines =
    page.blocks?.flatMap((b) =>
      b.paragraphs.flatMap((p) =>
        p.lines.map((l) => ({ text: l.text.trim(), confidence: l.confidence })),
      ),
    ) || [];
  return (
    lines.length
      ? lines
      : page.text
          .split(/\r?\n/)
          .map((s) => ({ text: s.trim(), confidence: null }))
  ).filter((l) => l.text);
}
const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/(\d)(mg|mcg|iu|ml|g)\b/g, "$1 $2")
    .replace(/[^a-z0-9.]+/g, " ")
    .replace(/\.(?!\d)/g, " ")
    .trim()
    .replace(/ +/g, " ");
export function assess(line: ScanLine, items: Package[]) {
  const text = " " + clean(line.text) + " ";
  const candidates = items.filter(
    (m) =>
      m.manufacturer !== "MedMate QA" &&
      [m.brand_name, m.generic_name].some(
        (n) => n && clean(n).length >= 4 && text.includes(" " + clean(n) + " "),
      ),
  );
  const warnings: string[] = [];
  if (line.confidence !== null && line.confidence < 85)
    warnings.push("Unclear print");
  if (!candidates.length) warnings.push("No exact catalogue name");
  if (candidates.length > 1) warnings.push("Several possible packages");
  const match = candidates.length === 1 ? candidates[0] : undefined;
  if (match) {
    const strengths = text.match(/\b\d+(?:\.\d+)? (?:mg|mcg|iu|ml|g)\b/g) || [];
    if (
      !match.strength ||
      strengths.length !== 1 ||
      strengths[0] !== clean(match.strength)
    )
      warnings.push("Check missing or conflicting strength");
    const brand = clean(match.brand_name || "");
    const strength = clean(match.strength || "");
    const expected = brand.replace(/ (\d+(?:\.\d+)?)$/, (part, num) =>
      strength.startsWith(num + " ") ? "" : part,
    );
    if (
      !brand ||
      ![brand + " " + strength, expected + " " + strength].includes(text.trim())
    )
      warnings.push("Compare the full brand and wording manually");
    if (!verified(match)) warnings.push("Package not verified");
  }
  if (
    /\b(stop|hold|avoid|discontinue|allergy|allergic|not|omit|cancel)\b/i.test(
      text,
    )
  )
    warnings.push("Check instruction before proceeding");
  return {
    candidates,
    warnings,
    eligible: warnings.length ? undefined : match,
  };
}
