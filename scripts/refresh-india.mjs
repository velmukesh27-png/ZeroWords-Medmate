import { readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
const source =
  "https://medicinenutri.com/data/medicinenutri-brand-compositions.json";
const text = z.string().trim().min(1).max(300);
const schema = z.object({
  licence: z.literal("CC BY 4.0"),
  licence_url: z.literal("https://creativecommons.org/licenses/by/4.0/"),
  credit: text,
  version: z.iso.date(),
  brands: z
    .array(
      z.object({
        brand: text,
        form: text,
        maker: z.string().trim(),
        ingredients: z
          .array(z.object({ name: text, strength: z.string().trim() }))
          .min(1),
        url: z
          .string()
          .regex(/^https:\/\/medicinenutri\.com\/medicine\/[a-z0-9-]+\/$/),
      }),
    )
    .min(1000),
});
const response = process.argv[2]
  ? JSON.parse(await readFile(process.argv[2], "utf8"))
  : await fetch(source, { signal: AbortSignal.timeout(30000) }).then((r) => {
      if (!r.ok) throw Error("Download failed");
      return r.json();
    });
const data = schema.parse(response);
const seen = new Set();
for (const row of data.brands) {
  if (seen.has(row.url)) throw Error("Duplicate brand link");
  seen.add(row.url);
}
data.brands.sort((a, b) =>
  a.brand.localeCompare(b.brand, "en-IN", { numeric: true }),
);
await writeFile(
  "public/india-brands.json",
  JSON.stringify({ ...data, source }) + "\n",
);
console.log("Indian references", data.brands.length);
