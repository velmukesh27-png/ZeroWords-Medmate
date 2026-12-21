import { matches } from "./catalogue";
export type IndianBrand = {
  brand: string;
  maker: string;
  form: string;
  url: string;
  ingredients: { name: string; strength: string }[];
};
export function filterIndia(rows: IndianBrand[], query: string, form: string) {
  return rows.filter(
    (r) =>
      (!form || r.form === form) &&
      matches(
        [
          r.brand,
          r.maker,
          r.form,
          ...r.ingredients.flatMap((i) => [i.name, i.strength]),
        ].join(" "),
        query,
      ),
  );
}
// Curated cross-references only. Do not infer image identity from a shared brand prefix.
export function relatedPackage(
  row: IndianBrand,
  items: Record<string, any>[],
  version: string,
) {
  if (version !== "2026-11-05" || row.ingredients.length !== 1) return;
  const i = row.ingredients[0];
  const expected =
    row.url === "https://medicinenutri.com/medicine/dolo-650/" &&
    row.brand === "Dolo 650" &&
    row.maker === "Micro Labs"
      ? "Dolo-650"
      : row.url === "https://medicinenutri.com/medicine/pacimol-650/" &&
          row.brand === "Pacimol 650" &&
          row.maker === "Ipca"
        ? "Pacimol 650"
        : null;
  if (
    expected &&
    row.form === "Tablet" &&
    i.name === "Paracetamol" &&
    i.strength === "650 mg"
  ) {
    return items.find(
      (m) =>
        m.source === "https://doi.org/10.17632/zbnhmbbymd.1" &&
        m.manufacturer === row.maker &&
        m.brand_name === expected &&
        m.strength === i.strength &&
        m.generic_name === i.name &&
        m.dosage_form === row.form,
    );
  }
  if (
    row.url === "https://medicinenutri.com/medicine/asthalin-inhaler/" &&
    row.brand === "Asthalin Inhaler" &&
    row.form === "Inhaler" &&
    row.maker === "Cipla" &&
    i.name === "Salbutamol" &&
    i.strength === "100 mcg per puff"
  )
    return items.find(
      (m) =>
        m.source ===
          "https://commons.wikimedia.org/wiki/File:Cipla_inhaler.jpg" &&
        m.brand_name === "Asthalin" &&
        m.strength === "100 mcg/dose" &&
        m.manufacturer === "Cipla" &&
        m.generic_name === i.name &&
        m.dosage_form === "CFC-free inhaler",
    );
  if (
    row.url === "https://medicinenutri.com/medicine/electral/" &&
    row.brand === "Electral" &&
    row.form === "Powder sachet" &&
    row.maker === "FDC" &&
    i.name === "Oral rehydration salts" &&
    i.strength === "WHO formula"
  )
    return items.find(
      (m) =>
        m.source === "https://commons.wikimedia.org/wiki/File:Ors_sachet.jpg" &&
        m.brand_name === "Electral" &&
        m.strength === "21.80 g per sachet" &&
        m.generic_name === "Oral rehydration salts IP" &&
        m.manufacturer === "FDC Limited" &&
        m.dosage_form === row.form,
    );
}
