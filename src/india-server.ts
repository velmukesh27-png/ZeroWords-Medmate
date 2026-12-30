import { exactReference, type Identity } from "./bill-match.js";
import { referenceNames } from "./medicine-lines.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
const hash = "3e461bcb63baa39ac11b5d1dab3af0bca3fce4df4d4c3fa270a032cfe8db5f85";
type Product = [string, string, string, string, number];
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/(\d)(mg|ml|mcg|iu|g)\b/g, "$1 $2")
    .replace(/[^a-z0-9.]+/g, " ")
    .trim();
export function buildIndex(bytes: Buffer) {
  if (createHash("sha256").update(bytes).digest("hex") !== hash) throw Error();
  const rows: Product[] = JSON.parse(
    gunzipSync(bytes, { maxOutputLength: 50000000 }).toString(),
  );
  if (rows.length !== 215687) throw Error();
  const forms = [...new Set(rows.map((x) => x[2]))].sort();
  const index = rows.map(
    ([name, maker, form, ingredients]) =>
      " " + normalize([name, maker, form, ingredients].join(" ")) + " ",
  );
  const search = (
    query: string,
    form: string,
    offset: number,
    details?: Identity,
  ) => {
    const q = normalize(query);
    const terms = q
      .split(" ")
      .filter(Boolean)
      .map((t) => (/\d/.test(t) || t.length <= 3 ? " " + t + " " : " " + t));
    const first: number[] = [],
      rest: number[] = [];
    if (q.length >= 2)
      for (let i = 0; i < rows.length; i++) {
        if (form && rows[i][2] !== form) continue;
        if (!terms.every((t) => index[i].includes(t))) continue;
        if (index[i].startsWith(" " + q + " ")) first.push(i);
        else rest.push(i);
      }
    return {
      exact:
        details && !form && offset === 0
          ? exactReference(details, rows)
          : undefined,
      items: first
        .concat(rest)
        .slice(offset, offset + 24)
        .map((i) => rows[i]),
      count: first.length + rest.length,
      forms,
      total: rows.length,
    };
  };
  return Object.assign(search, {
    names: referenceNames(rows),
    makers: [...new Set(rows.map((r) => r[1]))],
  });
}
let cache: Promise<ReturnType<typeof buildIndex>> | undefined;
export async function catalogue(db: SupabaseClient) {
  if (!cache)
    cache = (async () => {
      const { data, error } = await db.storage
        .from("india-catalogue")
        .download(hash + ".bin");
      if (!data || error) throw Error();
      return buildIndex(Buffer.from(await data.arrayBuffer()));
    })().catch((e) => {
      cache = undefined;
      throw e;
    });
  return cache;
}
