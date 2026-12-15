import { Activity } from "./activity";
import { useState, useEffect } from "react";
import { api, day, languages, type Props, type Row } from "./api";
import { Overview } from "./overview";
import "./chart.css";
export function Admin({ state, page, run }: Props) {
  const [report, status] = useState("");
  const [query, search] = useState("");
  const [from, start] = useState(day(-30)),
    [to, end] = useState(day()),
    [language, set] = useState(""),
    [rows, show] = useState<Row[]>([]);
  useEffect(() => {
    if (page !== "Analytics") return;
    show([]);
    if (!from || !to || from > to) {
      status("Choose a valid date range.");
      return;
    }
    status("Loading report…");
    {
      let active = true;
      api("stats", { from, to, language })
        .then((r) => {
          if (active) {
            show(r.rows);
            status("");
          }
        })
        .catch(() => {
          if (active) status("Report unavailable. Please try again.");
        });
      return () => {
        active = false;
      };
    }
  }, [from, to, language, page]);
  if (page === "Accounts")
    return (
      <>
        <input
          type="search"
          placeholder="Find account by email or role"
          aria-label="Find account"
          onChange={(e) => search(e.target.value.toLowerCase())}
        />
        {state.accounts
          .filter((q: Row) =>
            (q.email + " " + q.role).toLowerCase().includes(query),
          )
          .map((q: Row) => (
            <section className="accounts" key={q.id}>
              {q.email} · {q.role}
              {state.uid !== q.id && (
                <select
                  aria-label="Assign role"
                  value={q.role}
                  onChange={(e) => {
                    if (
                      confirm(
                        "Confirm authorization and professional credentials for " +
                          e.target.value +
                          "?",
                      )
                    )
                      run("assign", {
                        id: q.id,
                        role: e.target.value,
                        confirmed: true,
                      });
                  }}
                >
                  {["patient", "pharmacist", "caregiver", "administrator"].map(
                    (r) => (
                      <option key={r}>{r}</option>
                    ),
                  )}
                </select>
              )}
            </section>
          ))}
        <h2>Recent audit activity</h2>
        {state.audit.map((q: Row, i: number) => (
          <p key={i}>
            {q.created_at} · {q.action}
          </p>
        ))}
      </>
    );
  const csv = [
    "day,language,metric,events,people",
    ...rows.map((r) =>
      [r.day, r.language, r.metric, r.total, r.people].join(","),
    ),
  ].join("\n");
  return (
    <>
      <Overview state={state} />
      <section>
        <h2>Consenting users · daily activity</h2>
        <p>
          Groups below five people are hidden. A dash means no reportable data.
          Reports are voluntary. Unreported doses remain unknown.
        </p>
        <div className="filters">
          <input
            aria-label="From"
            type="date"
            value={from}
            onChange={(e) => start(e.target.value)}
          />
          <input
            aria-label="To"
            type="date"
            value={to}
            onChange={(e) => end(e.target.value)}
          />
          <select
            aria-label="Language filter"
            onChange={(e) => set(e.target.value)}
          >
            <option value="">All languages</option>
            {Object.entries(languages).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <a
          href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv)}
          download="activity.csv"
        >
          Export aggregate CSV
        </a>
      </section>
      <p role="status">{report}</p>
      <Activity rows={rows} />
      <section>
        <h2>Daily breakdown</h2>
        {!rows.length && "No reportable groups"}
        {rows.map((r, i) => (
          <div key={i}>
            <p>
              {r.day} · {languages[r.language]} · {r.metric} · {r.total} events
              from {r.people} people
            </p>
            <progress
              value={r.total}
              max={Math.max(...rows.map((v) => v.total))}
            />
          </div>
        ))}
      </section>
    </>
  );
}
