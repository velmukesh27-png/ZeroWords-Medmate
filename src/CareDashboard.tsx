import { RefillAlerts } from "./Inventory";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  RefreshCw,
  CheckCircle2,
  Clock3,
  CircleHelp,
  CircleX,
  Bell,
} from "lucide-react";
import { adherence, doseStatus, ist } from "./adherence";
import type { Row, Props } from "./api";
const labels = {
  taken: "Reported taken",
  missed: "Reported missed",
  unreported: "No report",
  upcoming: "Upcoming",
};
const icons = {
  taken: CheckCircle2,
  missed: CircleX,
  unreported: CircleHelp,
  upcoming: Clock3,
};
const keys = Object.keys(labels) as (keyof typeof labels)[];
const labelDate = (d: string) =>
  new Date(d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
export function CareDashboard({
  state,
  run,
  person,
  choose,
  date,
  setDate,
  refresh,
}: Omit<Props, "page"> & {
  person: string;
  choose: (id: string) => void;
  date: string;
  setDate: (d: string) => void;
  refresh: () => Promise<void>;
}) {
  const [days, range] = useState(7),
    [busy, wait] = useState(false);
  const now = ist(),
    { history, total, reports, due, rate } = adherence(
      state.plans,
      person,
      days,
      now,
    );
  const selected =
    history.find((d) => d.date === date) ?? history[history.length - 1];
  const email = state.patients?.[person];
  const link = state.links?.find((q: Row) => q.email === email);
  const follow = selected.doses.filter((p) =>
    ["missed", "unreported"].includes(doseStatus(p, selected.date, now)),
  );
  return (
    <div className="care">
      <div className="care-top">
        <div>
          <small>READ ONLY · IST</small>
          <h1>Caregiver dashboard</h1>
        </div>
        <button
          className="light"
          disabled={busy}
          onClick={async () => {
            wait(true);
            try {
              await refresh();
            } finally {
              wait(false);
            }
          }}
        >
          <RefreshCw />
          {busy ? "Checking…" : "Refresh"}
        </button>
      </div>
      <p role="status">
        Last checked{" "}
        {new Date(state.checkedAt ?? Date.now()).toLocaleTimeString("en-IN", {
          timeZone: "Asia/Kolkata",
        })}{" "}
        IST · Checks every minute while open
      </p>
      {!person ? (
        <section>
          <h2>No shared schedules</h2>
          <p>
            Ask the patient to open Sharing and create a caregiver code. For a
            single photo, use Medicine Uploader instead.
          </p>
          <Link to="/Settings">Accept a caregiver invitation</Link>
        </section>
      ) : (
        <>
          <section>
            <label>
              <Users size={20} /> Person you support
              <select
                aria-label="Shared schedule"
                value={person}
                onChange={(e) => choose(e.target.value)}
              >
                {Object.entries(state.patients).map(([id, name]) => (
                  <option key={id} value={id}>
                    {String(name || id.slice(0, 8))}
                  </option>
                ))}
              </select>
            </label>
            <p>
              {link?.notify
                ? "In-app report alerts enabled"
                : "The patient can enable report alerts in Sharing."}{" "}
              <Link to="/Settings">Manage access</Link>
            </p>
          </section>
          <RefillAlerts state={state} person={person} />
          {!!state.alerts?.length && (
            <section>
              <h2>
                <Bell size={20} /> Report updates · All shared patients
              </h2>
              {state.alerts.map((q: Row) => {
                const p = state.plans.find((item: Row) => item.id === q.planId);
                return (
                  <div className="care-notice" key={q.id}>
                    <div>
                      {p ? (
                        <>
                          <b>{state.patients[p.patient_id]}</b> ·{" "}
                          {p.brand_name || p.generic_name} ·{" "}
                          {p.scheduled_time.slice(0, 5)}
                        </>
                      ) : (
                        "Shared dose report updated"
                      )}
                      <br />
                      <small>
                        {new Date(q.created_at).toLocaleString("en-IN", {
                          timeZone: "Asia/Kolkata",
                        })}{" "}
                        IST
                      </small>
                    </div>
                    <button
                      className="light"
                      onClick={() => run("dismiss", { id: q.id })}
                    >
                      Dismiss
                    </button>
                  </div>
                );
              })}
            </section>
          )}
          <section className="care-summary">
            <div className="care-top">
              <h2>Medicine adherence</h2>
              <select
                aria-label="Monitoring period"
                value={days}
                onChange={(e) => {
                  range(+e.target.value);
                  setDate(now.date);
                }}
              >
                <option value={7}>Last 7 days</option>
                <option value={30}>Last 30 days</option>
              </select>
            </div>
            <div className="care-metrics">
              <div>
                <strong>{rate === null ? "—" : rate + "%"}</strong> Taken among
                reports
                <small>
                  {total.taken} taken · {total.missed} missed
                </small>
              </div>
              <div>
                <strong>
                  {reports} / {due}
                </strong>{" "}
                Doses with reports
                <small>
                  {total.unreported} without a report · {total.upcoming}{" "}
                  upcoming
                </small>
              </div>
            </div>
            <p>
              Based on patient reports for currently approved plans. Upcoming
              doses are excluded. No report means unknown, never assumed missed.
            </p>
            <h3>Select a day to see its schedule</h3>
            <div className="care-days">
              {history.map(({ date: d, counts: c, doses }) => (
                <button
                  key={d}
                  aria-pressed={selected.date === d}
                  onClick={() => setDate(d)}
                  title={d}
                  aria-label={
                    labelDate(d) +
                    ", " +
                    keys.map((k) => c[k] + " " + labels[k]).join(", ")
                  }
                >
                  <span>{d === now.date ? "Today" : labelDate(d)}</span>
                  <div>
                    {keys.map(
                      (k) =>
                        c[k] > 0 && (
                          <i className={k} key={k} style={{ flex: c[k] }} />
                        ),
                    )}
                  </div>
                  <b>{doses.length ? c.taken + "/" + doses.length : "—"}</b>
                </button>
              ))}
            </div>
            <small>
              Reported taken / scheduled · Dash means no doses scheduled
            </small>
          </section>
          <section>
            <div className="care-top">
              <h2>
                {selected.date === now.date
                  ? "Today"
                  : labelDate(selected.date)}{" "}
                · {selected.doses.length} scheduled
              </h2>
              {selected.date !== now.date && (
                <button className="light" onClick={() => setDate(now.date)}>
                  Back to today
                </button>
              )}
            </div>
            <div className="care-counts">
              {keys.map((k) => {
                const Icon = icons[k];
                return (
                  <div key={k} className={k}>
                    <Icon />
                    <b>{selected.counts[k]}</b>
                    {labels[k]}
                  </div>
                );
              })}
            </div>
            {!!follow.length && (
              <>
                <h3>Check in with {email}</h3>
                {follow.map((p) => (
                  <p key={p.id}>
                    <b>
                      {p.scheduled_time.slice(0, 5)} ·{" "}
                      {p.brand_name || p.generic_name} {p.strength}
                    </b>{" "}
                    · {labels[doseStatus(p, selected.date, now)]}
                  </p>
                ))}
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
