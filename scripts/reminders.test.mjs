import { test } from "node:test";
import assert from "node:assert/strict";
import { claimMinute, dueMinute } from "../src/reminders.ts";
const now = Date.parse("2026-12-30T04:15:00Z"),
  p = {
    scheduled_time: "09:45:00",
    start_date: "2026-12-29",
    end_date: "2026-12-30",
    approval_status: "approved",
    reminder_enabled: true,
  };
const state = { uid: "example", role: "patient", plans: [p] };
test("Reminder starts at scheduled IST minute and catches up for five minutes", () => {
  assert.equal(dueMinute(state, now - 1), undefined);
  assert.ok(dueMinute(state, now));
  assert.equal(dueMinute(state, now), dueMinute(state, now + 359999));
  assert.equal(dueMinute(state, now + 360000), undefined);
});
test("No alerts for disabled, past, unapproved, nonpatient or already reported plans", () => {
  for (const change of [
    { reminder_enabled: false },
    { approval_status: "revoked" },
    { end_date: "2026-12-29" },
    { start_date: "2026-12-31" },
    ...["taken", "missed"].map((result) => ({
      reports: { "2026-12-30": result },
    })),
  ])
    assert.equal(
      dueMinute({ ...state, plans: [{ ...p, ...change }] }, now),
      undefined,
    );
  assert.equal(dueMinute({ ...state, role: "caregiver" }, now), undefined);
});
test("Concurrent plans share a reminder, reloading does not repeat it and a later time can fire", () => {
  const first = dueMinute({ ...state, plans: [p, p] }, now);
  assert.ok(claimMinute(null, first));
  assert.equal(claimMinute(first, dueMinute(state, now)), false);
  assert.ok(
    claimMinute(
      first,
      dueMinute(
        { ...state, plans: [p, { ...p, scheduled_time: "09:46" }] },
        now + 60000,
      ),
    ),
  );
  assert.equal(
    dueMinute(
      { ...state, plans: [{ ...p, scheduled_time: "23:59" }] },
      Date.parse("2026-12-30T18:30:00Z"),
    ),
    undefined,
  );
});
