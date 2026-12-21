// Only reviewed source URLs and exact files. Re-running never changes verification.
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import sharp from "sharp";
const list = [
  [
    "6/64/Paracetamol_650.jpg",
    "0f5759e19ac84c6dbd3008224abfb9c0fe14ae4132ca46250a489aca1468d68b",
    "Paracetamol",
    "Welset-650",
    "650 mg",
    "Tablet",
    "Dineshkumar Nallaveerappan",
  ],
  [
    "9/97/Diabetmin.jpg",
    "b977d1c2f5d13794f6733dbf721a41db1ee690d9920274c206c1170091670db5",
    "Metformin",
    "Diabetmin",
    "500 mg",
    "Film-coated tablet",
    "Abdsomod",
    90,
  ],
  [
    "0/07/Panadol_500_mg.jpg",
    "891c62e0e206d294d7a13bed5ca0dc8eaaa9c738400327bb77b3fe468b2d06e8",
    "Paracetamol",
    "Panadol",
    "500 mg",
    "Tablet",
    "JIP",
  ],
];
list.push(
  ...[
    [
      "0/08/Generic_Propecia.jpg",
      "b1b918532ab2d2871b3a2ee88aad9d58e20019ad936cf19193bdc09b955061a4",
      "Finasteride",
      "Fincover",
      "1 mg",
      "Tablet",
      "Kristoferb at English Wikipedia",
      null,
      "CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/",
      "Micro Labs",
    ],
    [
      "d/d1/Cipla_inhaler.jpg",
      "67631e64c341596893a03ceb1626f4e09f07037fd877c7bc369047708e2b56b1",
      "Salbutamol",
      "Asthalin",
      "100 mcg/dose",
      "CFC-free inhaler",
      "Kristoferb at English Wikipedia",
      null,
      "CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/",
      "Cipla",
    ],
    [
      "thumb/7/79/Tranylcypromine_India.jpg/960px-Tranylcypromine_India.jpg",
      "6c3ae63a3293b7f9f27bf0c03487ae7c3e05633ec53e204d689908e5a7df2fb5",
      "Tranylcypromine",
      "Trancyp 10",
      "10 mg",
      "Tablet",
      "Vack Xu",
      null,
      "CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/",
      null,
    ],
    [
      "thumb/e/ea/Ors_sachet.jpg/960px-Ors_sachet.jpg",
      "2558a93fc4a751185e37b1a5c0dd8a9237bc601357832e0fdc248ca4378a5106",
      "Oral rehydration salts IP",
      "Electral",
      "21.80 g per sachet",
      "Powder sachet",
      "Shubjt",
      null,
      "CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/",
      "FDC Limited",
    ],
  ],
);
const e = process.env,
  target = process.argv[2];
if (!target || e.VITE_SUPABASE_URL !== "https://" + target + ".supabase.co")
  throw Error("Supply the matching project reference");
const db = createClient(e.VITE_SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const bucket = db.storage.from("medical");
function ok({ data, error }) {
  if (error) throw Error(error.message);
  return data;
}
if (ok(await db.storage.getBucket("medical")).public)
  throw Error("Expected private storage");
async function insert(table, fields) {
  const current = ok(
    await db.from(table).select("*").eq("id", fields.id).maybeSingle(),
  );
  if (!current) ok(await db.from(table).insert(fields));
  else if (Object.entries(fields).some(([k, v]) => current[k] !== v))
    throw Error("Existing record differs. No overwrite: " + table);
}
for (const [
  path,
  hash,
  generic_name,
  brand_name,
  strength,
  dosage_form,
  author,
  angle,
  terms,
  manufacturer,
] of list) {
  const file = path.startsWith("thumb/")
      ? path.split("/").at(-2)
      : path.split("/").pop(),
    source_url = "https://commons.wikimedia.org/wiki/File:" + file;
  const licence =
    terms ??
    (angle
      ? "CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/"
      : "CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/");
  const attribution =
    author +
    " · " +
    source_url +
    " · " +
    licence +
    " · resized" +
    (angle ? ", rotated" : "");
  const id = (kind) =>
    createHash("sha256")
      .update("medmate:" + kind + ":" + hash)
      .digest("hex")
      .slice(0, 32)
      .replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12})$/, "$1-$2-8$3-a$4-$5");
  const image_storage_path = "catalogue/" + hash + ".jpg";
  const existing = ok(await bucket.list("catalogue", { search: hash })).some(
    (x) => x.name === hash + ".jpg",
  );
  if (!existing) {
    let bytes = await fs.readFile(".workflows/" + file).catch(() => null);
    if (!bytes) {
      const res = await fetch(
        (path.startsWith("thumb/")
          ? "https://thumb.wikimedia.org/wikipedia/commons/"
          : "https://upload.wikimedia.org/wikipedia/commons/") + path,
      );
      if (!res.ok) throw Error("Download " + res.status);
      bytes = Buffer.from(await res.arrayBuffer());
    }
    if (createHash("sha256").update(bytes).digest("hex") !== hash)
      throw Error("Source changed. Review required.");
    const photo = await sharp(bytes)
      .rotate(angle ?? undefined)
      .resize(1500, 1500, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 91 })
      .toBuffer();
    ok(
      await bucket.upload(image_storage_path, photo, {
        contentType: "image/jpeg",
        upsert: false,
      }),
    );
  }
  const { signedUrl } = ok(
    await bucket.createSignedUrl(image_storage_path, 90),
  );
  const res = await fetch(signedUrl);
  if (
    !res.ok ||
    !(await sharp(Buffer.from(await res.arrayBuffer())).metadata()).width
  )
    throw Error("Image read failed");
  await insert("dataset_sources", {
    id: id("source"),
    dataset_name: brand_name,
    source_url,
    licence,
    attribution,
  });
  await insert("medicines", {
    id: id("product"),
    generic_name,
    brand_name,
    strength,
    dosage_form,
    ...(manufacturer ? { manufacturer } : {}),
    reference_source: id("source"),
  });
  await insert("medicine_images", {
    id: id("image"),
    medicine_id: id("product"),
    image_storage_path,
    image_source: source_url,
    licence,
    attribution,
  });
  console.log(brand_name, "linked · private image decoded");
}
