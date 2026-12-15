import templates from "./narration.json" with { type: "json" };

// A closed vocabulary prevents names, OCR text, notes or other free text
// from reaching speech synthesis. Both form and server rebuild the same draft.
const vocabulary = {
  en: [
    "Sample",
    "simulation",
    "oral",
    "topical",
    "token",
    "tablet",
    "capsule",
    "milligrams",
    "millilitres",
    "drops",
    "grams",
  ],
  ta: [
    "சாம்பிள்",
    "பயிற்சி",
    "வாய் வழியாக",
    "வெளிப்புறப் பயன்பாடு",
    "டோக்கன்",
    "மாத்திரை",
    "காப்ஸ்யூல்",
    "மில்லிகிராம்",
    "மில்லிலிட்டர்",
    "துளிகள்",
    "கிராம்",
  ],
  hi: [
    "सैंपल",
    "अभ्यास",
    "मुँह से",
    "बाहरी उपयोग",
    "टोकन",
    "गोली",
    "कैप्सूल",
    "मिलीग्राम",
    "मिलीलीटर",
    "बूँदें",
    "ग्राम",
  ],
  te: [
    "శాంపిల్",
    "సాధన",
    "నోటి ద్వారా",
    "బాహ్య వినియోగం",
    "టోకెన్",
    "మాత్ర",
    "క్యాప్సూల్",
    "మిల్లీగ్రాములు",
    "మిల్లీలీటర్లు",
    "చుక్కలు",
    "గ్రాములు",
  ],
  kn: [
    "ಸ್ಯಾಂಪಲ್",
    "ಅಭ್ಯಾಸ",
    "ಬಾಯಿಯ ಮೂಲಕ",
    "ಬಾಹ್ಯ ಬಳಕೆ",
    "ಟೋಕನ್",
    "ಮಾತ್ರೆ",
    "ಕ್ಯಾಪ್ಸುಲ್",
    "ಮಿಲಿಗ್ರಾಂ",
    "ಮಿಲಿಲೀಟರ್",
    "ಹನಿಗಳು",
    "ಗ್ರಾಂ",
  ],
  ml: [
    "സാമ്പിൾ",
    "പരിശീലനം",
    "വായിലൂടെ",
    "ബാഹ്യ ഉപയോഗം",
    "ടോക്കൺ",
    "ഗുളിക",
    "ക്യാപ്സ്യൂൾ",
    "മില്ലിഗ്രാം",
    "മില്ലിലിറ്റർ",
    "തുള്ളികൾ",
    "ഗ്രാം",
  ],
};
type Fields = {
  language: string;
  dose: string;
  route: string;
  time: string;
  start: string;
  days: number | string;
  food: string;
};
export function fictionalDraft(
  item: Record<string, any> | undefined,
  d: Fields,
) {
  const lang = d.language as keyof typeof templates;
  if (
    !item?.checked ||
    !item.verification_status ||
    item.brand_name !== "Training only" ||
    item.strength !== "—" ||
    item.dosage_form !== "Demo" ||
    !/^Sample [ABC]$/.test(item.generic_name) ||
    !Object.hasOwn(templates, lang)
  )
    return;
  const dose =
    /^(\d{1,4}(?:\.\d{1,3})?)\s*(tokens?|tablets?|capsules?|mg|ml|drops?|g)$/i.exec(
      d.dose.trim(),
    );
  const route = ["simulation", "oral", "topical"].indexOf(
    d.route.trim().toLowerCase(),
  );
  const date = new Date(d.start + "T00:00:00Z");
  if (
    !dose ||
    Number(dose[1]) <= 0 ||
    route < 0 ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(d.time) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(d.start) ||
    !Number.isFinite(+date) ||
    date.toISOString().slice(0, 10) !== d.start ||
    !Number.isInteger(+d.days) ||
    +d.days < 1 ||
    +d.days > 365 ||
    !["before", "with", "after", "empty", "unspecified"].includes(d.food)
  )
    return;
  const words = vocabulary[lang],
    t = templates[lang];
  const unit = ["token", "tablet", "capsule", "mg", "ml", "drop", "g"].indexOf(
    dose[2].toLowerCase().replace(/s$/, ""),
  );
  let noun = words[4 + unit];
  if (lang === "en" && unit < 3 && +dose[1] !== 1) noun += "s";
  if (lang === "en" && unit >= 3 && +dose[1] === 1)
    noun = noun.replace(/s$/, "");
  const values: Record<string, string> = {
    medicine: words[0] + " " + item.generic_name.slice(-1),
    dose: dose[1] + " " + noun,
    route: words[route + 1],
    time: d.time,
    start: date.toLocaleDateString(lang + "-IN", {
      dateStyle: "long",
      timeZone: "UTC",
    }),
    days: String(+d.days),
    food: t[d.food as keyof typeof t],
  };
  const text =
    t.warning + " " + t.template.replace(/\{(\w+)\}/g, (_, k) => values[k]);
  if (text.length <= 400) return text;
}
