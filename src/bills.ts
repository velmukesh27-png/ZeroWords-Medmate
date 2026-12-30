import type { Region } from "./medicine-lines";
const skip =
  /\b(hsn|code|plot|less|balance|change|gross|female|male|roll|cotton|gauze|surgical|invoice|gstin|cgst|sgst|gst|address|phone|customer|patient|doctor|dr|pharmacy|pharmacist|total|payment|discount|payable|refund|returned|cancelled|void|subtotal|taxable|savings|prescriber|supplies|gloves?|masks?|strips|syringes?|glucometer|bandage|disclaimer|fictional|unknown test item|do not use)\b/i;
const form =
  /\b(tabs?|tablets?|caps?|capsules?|syrup|syr|syp|inhaler|drops?|inj|injection|suspension|gel|cream|ointment|lozenges|sachets?)\b/i;
export function detectBill(rows: Region[], names: Set<string>) {
  return rows.map((r) => {
    const t = r.text.trim();
    const excluded =
      skip.test(t) ||
      /^(?:qty|batch|exp|mrp|price|amount|bill|date|cash|net|paid|tax|order|txn|disc)\b/i.test(
        t,
      );
    const words = t.toLowerCase().match(/\b[a-z]{4,}\b/g) || [];
    const match = words.find(
      (w) =>
        !form.test(w) &&
        !/^(strip|batch|pack|solution|liquid|amount|rate|product|dispersible|sustained|release|cough|vitamin)$/.test(
          w,
        ) &&
        names.has(w),
    );
    const signal = form.test(t) || /\d\s*(mg|mcg|ml|gm?|iu)\b/i.test(t);
    const candidate =
      !excluded &&
      (signal ||
        (!!match &&
          (/^\d{1,3}[.)]?\s+.*\d/.test(t) ||
            /\d+(?:\.\d+)?\s+[\d,.]+/.test(t) ||
            /\bstrip\b/i.test(t))));
    return {
      ...r,
      candidate,
      matches: candidate && match ? [match] : [],
      reason: !candidate
        ? "Other bill text"
        : !match
          ? "No catalogue name found"
          : r.confidence < 80
            ? "Low OCR confidence"
            : "Possible catalogue word",
    };
  });
}
