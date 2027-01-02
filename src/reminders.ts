import type { Row } from "./api";
// Same-minute plans share one generic alert. Catch up for five minutes after a suspended tab wakes.
export function dueMinute(state: Row, now = Date.now()) {
  if (state.role !== "patient" || !state.uid) return;
  const stamp = new Date(now + 19800000).toISOString(),
    date = stamp.slice(0, 10);
  const minute = Number(stamp.slice(11, 13)) * 60 + Number(stamp.slice(14, 16));
  let latest = -1;
  for (const p of state.plans) {
    if (
      p.approval_status !== "approved" ||
      !p.reminder_enabled ||
      p.start_date > date ||
      p.end_date < date ||
      p.reports?.[date]
    )
      continue;
    const [h, m] = p.scheduled_time.split(":").map(Number),
      due = h * 60 + m;
    if (due <= minute && minute - due <= 5) latest = Math.max(latest, due);
  }
  return latest < 0 ? undefined : date + "-" + String(latest).padStart(4, "0");
}
export function claimMinute(previous: string | null, minute: string) {
  return !previous || previous < minute;
}
