import { verified, missingDetails } from "./catalogue.js";
import type { Row } from "./api";
export type Identity = {
  name: string;
  strength: string;
  form: string;
  maker: string;
};
const normal = (s: string) => s.toLowerCase().trim().replace(/\s+/g, " ");
const dosage = (s: string) =>
  (
    ({
      tab: "tablet",
      cap: "capsule",
      inj: "injection",
      syp: "syrup",
    }) as Record<string, string>
  )[normal(s).replace(/\.$/, "")] || normal(s);
const strength = (s: string) =>
  normal(s).replace(/(\d)\s+(mg|mcg|g|ml|iu)\b/g, "$1$2");
function brand(s: string, value: string) {
  const m = value.match(/^(\d+(?:\.\d+)?)(?:mg|mcg|g|iu)$/);
  const name = normal(s);
  if (
    m &&
    [...name.matchAll(/(?:\s|-)(\d+(?:\.\d+)?)$/g)].some((x) => x[1] === m[1])
  )
    return name.slice(0, -m[1].length - 1);
  return name;
}
export function identity(d: Identity) {
  const value = strength(d.strength),
    name = brand(d.name, value),
    form = dosage(d.form),
    maker = normal(d.maker);
  if (
    !/^\d+(?:\.\d+)?(?:mg|mcg|g|ml|iu)(?:\/(?:\d+)?ml)?$/.test(value) ||
    !name ||
    !form ||
    !maker
  )
    return;
  return { name, value, form, maker };
}
export function photoMatch(d: Identity, items: Row[]) {
  const key = identity(d);
  if (!key) return;
  const matches = items.filter(
    (m) =>
      m.brand_name &&
      m.manufacturer &&
      m.strength &&
      m.dosage_form &&
      m.generic_name &&
      normal(m.generic_name) !== key.name &&
      normal(m.manufacturer) === key.maker &&
      dosage(m.dosage_form) === key.form &&
      strength(m.strength) === key.value &&
      brand(m.brand_name, key.value) === key.name,
  );
  if (
    matches.length !== 1 ||
    !verified(matches[0]) ||
    missingDetails(matches[0]).length ||
    matches[0].manufacturer === "MedMate QA"
  )
    return;
  return matches[0];
}
export function exactReference(
  d: Identity,
  rows: readonly [string, string, string, string, number][],
) {
  const key = identity(d);
  if (!key) return;
  const wanted = key.name + " " + key.value + " " + key.form;
  let found;
  for (const row of rows) {
    if (
      normal(row[1]) !== key.maker ||
      dosage(row[2]) !== key.form ||
      strength(row[0]) !== wanted
    )
      continue;
    const ingredients = strength(row[3]);
    if (
      ingredients.includes("+") ||
      !ingredients.endsWith(" " + key.value) ||
      found
    )
      return;
    found = row;
  }
  return found;
}
