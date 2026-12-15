import examples from "./demo126.json" with { type: "json" };
type RecordData = Record<string, any>;
const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

// Local workshop format. Extract fields from OCR, never from the upload filename.
export function workshopRows(
  raw: string,
  confidence: number,
  library: RecordData[],
) {
  if (!raw || !Number.isFinite(confidence) || confidence < 80) return;
  const lines = raw.split(/\r?\n/).map(norm).filter(Boolean);
  const index = lines.indexOf("simulation only. do not take any medicine.");
  if (
    index < 1 ||
    !lines.slice(0, index).some((x) => x.includes("fictional test only")) ||
    lines.at(-1) !== "training tokens only. pharmacist review required."
  )
    return;
  const header =
    /^start today *\/ *once daily *\/ *([1-9]\d?) days *\/ *ist$/.exec(
      lines[index + 1],
    );
  if (!header) return;
  const entries = lines.slice(index + 2, -1);
  if (!entries.length || entries.length % 2 || entries.length > 30) return;
  const seen = new Set<string>();
  const rows = [];
  for (let i = 0; i < entries.length; i += 2) {
    const names = entries[i].split(/ *\/ */);
    const details =
      /^([1-6] tokens?) *\/ *((?:[01]\d|2[0-3]):[0-5]\d) *\/ *(before|after|with) food$/.exec(
        entries[i + 1],
      );
    if (names.length !== 3 || !details) return;
    const matches = library.filter(
      (g) =>
        g.checked &&
        g.verification_status &&
        g.url &&
        [g.generic_name, g.brand_name, g.strength].every(
          (s, j) => s && norm(s) === names[j],
        ),
    );
    if (matches.length !== 1 || seen.has(matches[0].id)) return;
    const medicine = matches[0].id;
    seen.add(medicine);
    rows.push({
      medicine,
      dose: details[1],
      time: details[2],
      food: details[3],
      route: "Simulation",
      days: header[1],
      language: "ta",
    });
  }
  return rows;
}

export function workshopRecording(
  item: RecordData | undefined,
  fields: RecordData,
) {
  if (
    !item ||
    fields.language !== "ta" ||
    fields.dose !== "1 token" ||
    fields.route !== "Simulation" ||
    Number(fields.days) !== 7
  )
    return;
  const i = examples.findIndex(
    ([generic, brand, strength, form, time, food]) =>
      item.generic_name === generic &&
      item.brand_name === brand &&
      item.strength === strength &&
      item.dosage_form === form &&
      fields.time === time &&
      fields.food === food,
  );
  if (i < 0) return;
  const script = examples[i][6];
  return { script, clip: "/journey/ta-case" + i + ".mp3" };
}
export function workshopPlan(p: RecordData) {
  if (p.approval_status !== "approved") return;
  const match = workshopRecording(p, {
    ...p,
    time: p.scheduled_time.slice(0, 5),
    food: p.food_instruction,
    days: 1 + (Date.parse(p.end_date) - Date.parse(p.start_date)) / 86400000,
  });
  if (match && match.script === p.additional_instruction) return match;
}
