import type { Row } from "./api";

export type Question = {
  kind: 0 | 1 | 2 | 3;
  answer: string;
  options: string[];
};
export function countable(dose: string) {
  const match = /^([1-6])\s+(?:tablets?|capsules?|tokens?)$/i.exec(dose.trim());
  return match ? Number(match[1]) : 0;
}
export function questions(plan: Row, plans: Row[], demo: boolean) {
  const result: Question[] = [];
  function add(kind: Question["kind"], answer: string, alternatives: string[]) {
    const options = [
      answer,
      ...alternatives.filter((v) => v !== answer).slice(0, 2),
    ];
    if (options.length < 2) return;
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    result.push({ kind, answer, options });
  }
  const examples = ["Sample A", "Sample B", "Sample C"];
  if (
    demo &&
    plan.brand_name === "Training only" &&
    examples.includes(plan.generic_name) &&
    !plan.url
  )
    add(0, plan.generic_name, examples);
  else if (!plan.backUrl && plan.url && plan.image_storage_path) {
    const seen = new Set([plan.image_storage_path]);
    const other = plans.filter((p) => {
      if (
        p.backUrl ||
        !p.url ||
        !p.image_storage_path ||
        seen.has(p.image_storage_path) ||
        p.generic_name === plan.generic_name
      )
        return false;
      seen.add(p.image_storage_path);
      return true;
    });
    add(
      0,
      plan.id,
      other.map((p) => p.id),
    );
  }
  const time = plan.scheduled_time.slice(0, 5);
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    add(
      1,
      time,
      [8, 16].map(
        (h) =>
          String((parseInt(time) + h) % 24).padStart(2, "0") + time.slice(2),
      ),
    );
  }
  const count = countable(plan.dose);
  if (count) {
    const first = Math.min(4, Math.max(1, count - 1));
    add(2, String(count), [first, first + 1, first + 2].map(String));
  }
  const meals = ["before", "after", "with"];
  if (meals.includes(plan.food_instruction))
    add(3, plan.food_instruction, meals);
  return result;
}
