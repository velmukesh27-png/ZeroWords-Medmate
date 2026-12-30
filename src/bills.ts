import { billMakers } from "./bill-maker";
import type { Region } from "./medicine-lines";
const skip =
  /\b(malt|milk powder|health drink|plot|less|balance|change|gross|female|male|invoice|gstin|cgst|sgst|address|phone|customer|patient|doctor|dr|pharmacy|pharmacist|total|payment|discount|payable|refund|return(?:ed)?|cancelled|void|subtotal|taxable|savings|prescriber|disclaimer|fictional|unknown test item|do not use|consultation)\b/i;
const supply =
  /\b(gluco\s*meter|glucomer|(?:glucose|test|sugar|ketone|urine)\s+strips?|lancets?|gloves?|masks?|bandages?|thermometer|oximeter|gauze|cotton roll|swabs?|tape|cannula|iv (?:fluid )?set|suture|bp monitor|sanitizer|surgical clips|suction drain)\b/i;
const form =
  /\b(tabs?|tablets?|caps?|capsules?|pen|syrup|syr|syp|inhaler|drops?|inj|injection|suspension|gel|cream|oint|ointment|lozenges|sachets?|respules|lotion)\b/i;
const unit =
  /\b\d+(?:\.\d+)?\s*(?:mg|mcg|ml|gm?|iu|%)(?:\s*\/\s*(?:\d+\s*)?(?:ml|mg|g))?(?!\w)/i;
export function fields(text: string) {
  const body = text
    .replace(/^[| ]+/, "")
    .replace(/^\s*\d{1,3}[.)]?\s+/, "")
    .trim();
  const product = body.split(
    /\s*(?:\||--| - | @ |\s+x\s+\d|\s+[a-z]+[-\d]\w*\s+\d{2}\/\d{2}|\s+(?:batch|hsn|exp|mrp|qty|b\.no|gst|rs\.?)\b)/i,
  )[0];
  const units = product.match(new RegExp(unit.source, "ig")) || [];
  const strength =
    units.length === 1 &&
    !/[+@]|[\d.\/,][-.,@/]\d|\d\s*\/\s*\d|\d\s*[.,]\s+\d|\d\s*[-+]\s*\d/.test(
      product,
    )
      ? units[0]
      : "";
  const dosage = product.match(form)?.[0] || "";
  const name = product
    .split(unit)[0]
    .replace(/\s+\S*(?:@|\d)\S*(?:mg|mcg|ml|iu)\b.*$/i, "")
    .split(/\s+\d+(?:\.\d+)?(?:\s|$)/)[0]
    .replace(form, "")
    .replace(/^[ .:|()-]+|[ .:|(-]+$/g, "")
    .trim();
  return { name, strength, form: dosage };
}
export function detectBill(
  rows: Region[],
  names: Set<string>,
  makers: string[] = [],
) {
  return billMakers(rows, makers).map((r) => {
    const t = (r.productText || r.text).trim();
    const excluded =
      skip.test(r.text) ||
      /^(?:hsn|code|gst|qty|batch|exp|mrp|price|amount|bill|date|cash|net|paid|tax|order|txn|disc)\b/i.test(
        t,
      );
    const isSupply =
      !excluded &&
      (supply.test(t) ||
        /\bhand saniti[sz]er\b/i.test(t) ||
        (/\bsyringes?\b/i.test(t) &&
          !/\b(prefilled|inj|injection)\b/i.test(t)));
    const words = t.toLowerCase().match(/\b[a-z]{4,}\b/g) || [];
    const match = words.find(
      (w) =>
        !form.test(w) &&
        !/^(strips?|batch|pack|solution|liquid|amount|rate|product|dispersible|sustained|release|cough|cold|high|blue|make|relief|free|roll|gross|code|amps)$/.test(
          w,
        ) &&
        (w !== "vitamin" || /\bvitamin\s+[a-z]\d*\b/i.test(t)) &&
        names.has(w),
    );
    const signal =
      form.test(t) ||
      (unit.test(t) && (!/%/.test(t) || !!match)) ||
      /\b(ors|multivitamin|nasal spray|insulin|vitamin\s+[a-z]\d*)\b/i.test(t);
    const candidate =
      !excluded &&
      !isSupply &&
      (signal ||
        (!!match &&
          (/^\d{1,3}[.)]?\s+.*\d/.test(t) ||
            /\d+(?:\.\d+)?\s+[\d,.]+/.test(t) ||
            /\bstrips?\b/i.test(t) ||
            (new RegExp("^" + match + "(?:\\s|$)", "i").test(t) &&
              /\d/.test(t)))));
    return {
      ...r,
      candidate,
      supply: isSupply,
      matches: candidate && match ? [match] : [],
      reason: isSupply
        ? "Supply"
        : !candidate
          ? "Other bill text"
          : !match
            ? "No catalogue name found"
            : r.confidence < 80
              ? "Low OCR confidence"
              : "Possible catalogue word",
    };
  });
}
