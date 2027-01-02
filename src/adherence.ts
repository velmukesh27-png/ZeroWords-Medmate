import type { Row } from "./api";
export function ist(now = Date.now()) {
  const stamp = new Date(now + 19800000).toISOString();
  return { date: stamp.slice(0, 10), time: stamp.slice(11, 16) };
}
export function doseStatus(plan: Row, date: string, now = ist()) {
  const result = plan.reports?.[date];
  if (result === "taken" || result === "missed")
    return result as "taken" | "missed";
  return date > now.date ||
    (date === now.date && plan.scheduled_time.slice(0, 5) > now.time)
    ? "upcoming"
    : "unreported";
}
export function sharedPlans(plans: Row[], person: string) {
  return Array.from(
    new Map(
      plans
        .filter(
          (p) =>
            person &&
            p.patient_id === person &&
            p.approval_status === "approved",
        )
        .map((p) => [p.id, p]),
    ).values(),
  );
}
export function adherence(
  plans: Row[],
  person: string,
  days: number,
  now = ist(),
) {
  const shared = sharedPlans(plans, person);
  const total = { taken: 0, missed: 0, upcoming: 0, unreported: 0 };
  const history = Array.from({ length: days }, (_, i) => {
    const date = new Date(Date.parse(now.date) - (days - i - 1) * 86400000)
      .toISOString()
      .slice(0, 10);
    const counts = { taken: 0, missed: 0, upcoming: 0, unreported: 0 };
    const doses = shared
      .filter((p) => p.start_date <= date && date <= p.end_date)
      .sort((a, b) => a.scheduled_time.localeCompare(b.scheduled_time));
    for (const p of doses) {
      const k = doseStatus(p, date, now);
      counts[k]++;
      total[k]++;
    }
    return { date, counts, doses };
  });
  const reports = total.taken + total.missed,
    due = reports + total.unreported;
  return {
    total,
    history,
    reports,
    due,
    rate: reports ? Math.round((100 * total.taken) / reports) : null,
  };
}
