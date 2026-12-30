import templates from "./digit-features.json";
import type { Region } from "./medicine-lines";
import { fields } from "./bills";
type Word = [string, number, number];
export type PagePixels = {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray;
};
export function reviewNumber(
  r: Region & { words?: Word[] },
  image: PagePixels,
) {
  const amounts =
    r.text.match(
      /(?:^|[\s(])\d+(?:\.\d+)?\s*(?:mg|mcg|ml|gm?|iu|%)(?:\s*\/\s*(?:\d+\s*)?(?:ml|mg|g))?(?![\w/])/gi,
    ) || [];
  if (
    amounts.length > 1 ||
    /[+]|\d\s*[-/]\s*\d+\s*(?:mg|mcg|ml|iu|gm|g)\b/i.test(r.text)
  )
    return;
  const decimal = amounts[0]?.replace(/^[ (]/, "").trim();
  const raw =
    amounts.length === 1
      ? fields(r.text).strength ||
        (decimal?.includes(".") && !/\d[.,]\s+\d/.test(r.text) ? decimal : "")
      : "";
  const fallback = raw ? { value: raw, checked: false } : undefined;
  const pattern = /^([0-9@eOoSsIl©]{1,5})(mg|mcg|ml|iu|gm|g)$/i;
  const words = r.words?.filter((w) => pattern.test(w[0])) || [];
  if (words.length !== 1) return fallback;
  const [word, x0, x1] = words[0];
  const [, digits, suffix] = word.match(pattern)!;
  const start = r.text.indexOf(word);
  if (
    /^[\s]*[\/\d]*\//.test(r.text.slice(start + word.length)) ||
    start < 0 ||
    !/(?:^|\s|\()$/.test(r.text.slice(0, start)) ||
    /\d\s*$/.test(r.text.slice(0, start)) ||
    /[.,/]\d/.test(r.text.slice(start + word.length, start + word.length + 3))
  )
    return fallback;
  const stride = image.data.length / (image.width * image.height);
  const runs: number[][] = [];
  let active = false;
  for (let x = x0; x < x1; x++) {
    let top = image.height,
      bottom = -1;
    for (let y = r.bbox.y0; y < r.bbox.y1; y++)
      if (image.data[(y * image.width + x) * stride] < 150) {
        top = Math.min(top, y);
        bottom = y;
      }
    if (bottom < 0) {
      active = false;
      continue;
    }
    if (!active) runs.push([x, x, top, bottom]);
    const last = runs[runs.length - 1];
    last[1] = x;
    last[2] = Math.min(last[2], top);
    last[3] = Math.max(last[3], bottom);
    active = true;
  }
  if (runs.length !== word.length) return fallback;
  let value = "";
  for (const [left, right, top, bottom] of runs.slice(0, digits.length)) {
    const width = right - left + 1,
      height = bottom - top + 1;
    if (height < 8 || width < 3 || width / height > 1.1) return fallback;
    let mask = "";
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 12; x++) {
        const i =
          (top + Math.floor(((y + 0.5) * height) / 16)) * image.width +
          left +
          Math.floor(((x + 0.5) * width) / 12);
        mask += image.data[i * stride] < 150 ? "1" : "0";
      }
    const scores = Array(10).fill(Infinity);
    for (const [n, aspect, template] of templates as [
      number,
      number,
      string,
    ][]) {
      let error = Math.abs(aspect - width / height) * 32;
      for (let i = 0; i < 192; i++) if (template[i] !== mask[i]) error++;
      scores[n] = Math.min(error, scores[n]);
    }
    const best = Math.min(...scores),
      digit = scores.indexOf(best);
    if (best > 47 || scores.filter((v) => v < best + 6).length > 1)
      return fallback;
    value += digit;
  }
  if (value.startsWith("0")) return fallback;
  return { value: value + suffix, checked: true };
}
