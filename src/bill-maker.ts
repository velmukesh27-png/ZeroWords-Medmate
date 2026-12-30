import type { Region } from "./medicine-lines";
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[.,()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const marker =
  /\b(?:manufacturer|mfr|mfg(?:d)?(?:\s+by)?|manufactured\s+by)\s*[:=-]?\s+/i;
type Item = Region & {
  maker?: string;
  makerNote?: string;
  productText?: string;
};
function wrapped(rows: Region[]) {
  const out: Item[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i],
      next = rows[i + 1],
      a = r.words,
      b = next?.words;
    const hsn = a?.findIndex((w) => /^\d{4,6}$/.test(w[0])) ?? -1;
    if (
      a &&
      b &&
      r.bbox &&
      next?.bbox &&
      hsn >= 2 &&
      /\d\d\/\d\d/.test(r.text) &&
      next.bbox.y0 - r.bbox.y1 < r.bbox.y1 - r.bbox.y0 &&
      next.bbox.y0 >= r.bbox.y0 &&
      /^(?:(?:malt|milk powder|health drink)\s+)?\d+(?:\.\d+)?\s*(?:mg|gm?|iu|mcg|ml)\b/i.test(
        next.text,
      ) &&
      !/\b(?:total|return|refund|cancel|patient|doctor)\b/i.test(r.text)
    ) {
      const left = a[hsn - 1][1],
        right = a[hsn][1],
        tol = (r.bbox.y1 - r.bbox.y0) * 0.45;
      const lower = b.filter((w) => w[1] >= left - tol && w[1] < right - tol);
      if (
        lower.length &&
        Math.abs(lower[0][1] - left) <= tol &&
        /^[a-z]+$/i.test(a[hsn - 1][0]) &&
        lower.every((w) => /^[a-z.]+$/i.test(w[0]))
      ) {
        const product = [
          ...a.slice(0, hsn - 1),
          ...b.filter((w) => w[1] < left - tol),
        ]
          .map((w) => w[0])
          .join(" ")
          .replace(/^[;,\s]+/, "");
        const hint = [a[hsn - 1], ...lower].map((w) => w[0]).join(" ");
        out.push({
          ...r,
          productText: product,
          text: r.text + "\n" + next.text,
          words: [...a, ...b],
          bbox: {
            x0: Math.min(r.bbox.x0, next.bbox.x0),
            x1: Math.max(r.bbox.x1, next.bbox.x1),
            y0: r.bbox.y0,
            y1: next.bbox.y1,
          },
          confidence: Math.min(next.confidence, r.confidence),
          makerNote:
            "Possible manufacturer or marketer · " +
            hint +
            ". Confirm on pack.",
        });
        i++;
        continue;
      }
    }
    out.push(r);
  }
  return out;
}
export function billMakers(rows: Region[], makers: string[]): Item[] {
  const lookup = new Map<string, string>();
  for (const maker of makers) {
    const key = norm(maker);
    if (key.length < 3) continue;
    lookup.set(key, lookup.has(key) && lookup.get(key) !== maker ? "" : maker);
  }
  const mixedHeader = rows.some((r) =>
    /\b(?:mfr|manufacturer)\s*\/\s*(?:mkt|marketer)/i.test(r.text),
  );
  return wrapped(rows).map((r) => {
    if (
      r.makerNote ||
      /\b(?:patient|customer|doctor|prescriber|marketed|distributor|retailer|sold by)\b/i.test(
        r.text,
      )
    )
      return r;
    if (/\bmfr\s*\/\s*mkt/i.test(r.text))
      return {
        ...r,
        makerNote: "Manufacturer or marketer column. Confirm on pack.",
      };
    const marked = marker.exec(r.text);
    const from = marked ? marked.index + marked[0].length : 0;
    const parts = r.text.slice(from).split(/[|;]/);
    const found = new Set<string>();
    for (let j = marked ? 0 : 1; j < parts.length; j++) {
      const part = parts[j].trim();
      const m = lookup.get(norm(part));
      if (m) found.add(m);
    }
    if (!found.size && !/[|;]/.test(r.text) && r.text.length <= 300) {
      const tokens = r.text.slice(from).trim().split(/\s+/).slice(0, 32);
      for (let i = marked ? 0 : 1; i < tokens.length; i++)
        for (let end = i + 1; end <= Math.min(i + 10, tokens.length); end++) {
          if (end < tokens.length && !/^\d/.test(tokens[end])) continue;
          const m = lookup.get(norm(tokens.slice(i, end).join(" ")));
          if (m && (marked || end - i >= 2)) found.add(m);
        }
    }
    if (found.size !== 1) return r;
    const [maker] = found;
    if (mixedHeader && !marked)
      return {
        ...r,
        makerNote:
          "Possible manufacturer or marketer · " + maker + ". Confirm on pack.",
      };
    const start =
      marked?.index ?? r.text.toLowerCase().indexOf(maker.toLowerCase());
    return {
      ...r,
      maker,
      productText:
        start > 0 ? r.text.slice(0, start).replace(/[|;\s]+$/, "") : undefined,
    };
  });
}
