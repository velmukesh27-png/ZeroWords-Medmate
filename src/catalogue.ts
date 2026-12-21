export function missingDetails(m: Record<string, unknown>) {
  if (typeof m.photo !== "string" || !m.photo.startsWith("pharmassist-v1/"))
    return [];
  return Object.entries({
    brand_name: "brand",
    generic_name: "ingredients",
    strength: "strength",
    dosage_form: "form",
    manufacturer: "manufacturer",
  })
    .filter(([key]) => typeof m[key] !== "string" || !m[key].trim())
    .map(([, label]) => label);
}
export type Concept = [string, string];
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, " ")
    .replace(/(\d)(mg|mcg|ml|g)\b/g, "$1 $2")
    .trim();
export function matches(text: string, query: string, reference = false) {
  const value = normalize(text),
    tokens = normalize(query).split(/\s+/);
  if (query.trim() && !tokens[0]) return false;
  return tokens.every((t) => {
    if (reference && t === "paracetamol")
      return value.includes("acetaminophen") || value.includes(t);
    return /^\d/.test(t) ? value.split(" ").includes(t) : value.includes(t);
  });
}
export const verified = (m: Record<string, unknown>) =>
  m.checked === true && m.verification_status === true;
