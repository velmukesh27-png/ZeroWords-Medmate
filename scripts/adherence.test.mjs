import { test } from "node:test";
import assert from "node:assert/strict";
import { ist, adherence } from "../src/adherence.ts";
const now = ist(Date.parse("2026-03-01T04:30:00Z"));
const plan = {
  id: "A",
  patient_id: "one",
  approval_status: "approved",
  start_date: "2026-02-27",
  end_date: "2026-03-02",
  scheduled_time: "10:00:00",
  reports: { "2026-02-27": "taken", "2026-02-28": "missed" },
};
test("Days use India midnight across a month boundary", () => {
  assert.deepEqual(now, { date: "2026-03-01", time: "10:00" });
  assert.equal(ist(Date.parse("2026-02-28T18:30:00Z")).date, now.date);
  const a = adherence([plan], "one", 30, now);
  assert.equal(a.history.length, 30);
  assert.equal(a.history[0].date, "2026-01-31");
  assert.equal(a.due, 3);
  assert.equal(a.rate, 50);
});
test("Shared metrics exclude other patients, duplicates and superseded plans", () => {
  const a = adherence(
    [
      plan,
      plan,
      { ...plan, id: "B", patient_id: "two" },
      { ...plan, id: "C", approval_status: "superseded" },
    ],
    "one",
    7,
    now,
  );
  assert.deepEqual(a.total, {
    taken: 1,
    missed: 1,
    unreported: 1,
    upcoming: 0,
  });
  assert.equal(a.reports, 2);
  assert.equal(adherence([plan], "", 7, now).due, 0);
});
test("Unreported is unknown and upcoming is excluded from report coverage", () => {
  const a = adherence(
    [
      { ...plan, reports: null },
      { ...plan, id: "B", scheduled_time: "10:01", reports: null },
    ],
    "one",
    7,
    now,
  );
  assert.deepEqual(a.total, {
    taken: 0,
    missed: 0,
    unreported: 5,
    upcoming: 1,
  });
  assert.equal(a.due, 5);
  assert.equal(a.rate, null);
});
test("A corrected report counts once even for an early entry", () => {
  const a = adherence(
    [
      {
        ...plan,
        scheduled_time: "14:00",
        reports: { ...plan.reports, "2026-03-01": "taken" },
      },
    ],
    "one",
    7,
    now,
  );
  assert.equal(a.rate, 67);
  assert.equal(a.due, 3);
  assert.equal(a.total.upcoming, 0);
});
