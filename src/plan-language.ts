import { fictionalDraft } from "./fictional-voice.ts";
import seedSpeech from "./seed-speech.json" with { type: "json" };
import samples from "./sample-voices.json" with { type: "json" };
type Lang = keyof typeof samples;
// Only approved, closed-vocabulary training plans can change language.
// Never translate free text or reuse a clip based on the medicine name alone.
export function trainingVersion(p: Record<string, any>, language: Lang) {
  if (
    p.approval_status !== "approved" ||
    p.brand_name !== "Training only" ||
    p.dosage_form !== "Demo" ||
    p.strength !== "—" ||
    !/^Sample [ABC]$/.test(p.generic_name) ||
    !Object.hasOwn(samples, p.language) ||
    !Object.hasOwn(samples, language)
  )
    return;
  const time = p.scheduled_time.slice(0, 5),
    days = 1 + (Date.parse(p.end_date) - Date.parse(p.start_date)) / 86400000;
  const { dose, route, food_instruction: food, start_date: start } = p;
  const fields = { dose, route, food, time, start, days, language };
  const item = { ...p, checked: true, verification_status: true };
  const source = p.additional_instruction;
  if (
    p.generic_name === "Sample A" &&
    time === "10:00" &&
    dose === "1 token" &&
    route === "Simulation" &&
    food === "unspecified" &&
    days === 2 &&
    source === samples[p.language as Lang]
  )
    return {
      script: samples[language],
      clip: "/sample-audio/" + language + ".mp3",
      fields,
    };
  const index = ["Sample A", "Sample B", "Sample C"].indexOf(p.generic_name);
  const seed =
    ["08:00", "13:30", "20:00"][index] === time &&
    ["after", "with", "before"][index] === food &&
    days === 7 &&
    dose === "1 token" &&
    route === "Simulation" &&
    (source === seedSpeech[p.language as Lang][index] ||
      (p.language === "en" &&
        ["before", "after", "with"].includes(food) &&
        source ===
          "Training example only. " +
            p.generic_name +
            ". One token at " +
            time +
            ". " +
            food[0].toUpperCase() +
            food.slice(1) +
            " food. Do not take any medicine based on this example."));
  if (seed)
    return {
      fields,
      script: seedSpeech[language][index],
      clip: "/journey/" + language + "-seed" + index + ".wav",
    };
  if (
    !source ||
    source !== fictionalDraft(item, { ...fields, language: p.language })
  )
    return;
  const script = fictionalDraft(item, fields);
  if (!script) return;
  const fixed =
    p.generic_name === "Sample B" &&
    time === "09:30" &&
    start === "2026-12-15" &&
    days === 3 &&
    dose === "2 tokens" &&
    route === "Simulation" &&
    food === "after";
  return {
    script,
    fields,
    clip: fixed ? "/journey/" + language + "-b.mp3" : undefined,
  };
}
