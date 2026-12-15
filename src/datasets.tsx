import { useState, useEffect } from "react";
import { api, type Row } from "./api";
import { MatchReport } from "./matching";
export function Datasets() {
  const [rows, set] = useState<Row[]>([]),
    [message, say] = useState("Loading…");
  async function refresh() {
    try {
      const data = await api("workflows");
      set(data.rows);
      say(data.rows.length ? "" : "No workflow history");
    } catch {
      say("Workflow service unavailable. Check ADAPTION_SETUP.md.");
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  return (
    <>

      <section>
        <h2>Adaption Labs</h2>
        <p>Operator history · No patient uploads</p>
        <button onClick={refresh}>Refresh status</button>
        {message}
        {rows.map((q, i) => (
          <section key={i}>
            <h2>
              {q.stage} · {q.status}
            </h2>
            <p>Dataset ID · {q.dataset}</p>
            <p>Source · {q.source}</p>
            <p>Export · {q.export}</p>
            {q.error}
            <small>{q.updated} UTC</small>
          </section>
        ))}
      </section>
    </>
  );
}
