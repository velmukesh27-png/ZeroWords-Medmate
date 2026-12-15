import { languages, type Row } from "./api";
export function Activity({ rows }: { rows: Row[] }) {
  function panel(name: string, labels: Record<string, string>, key = "metric") {
    const series = Object.entries(labels).map(([k, label]) => ({
      label,
      value: rows
        .filter((r) => r[key] === k)
        .reduce((s, r) => s + Number(r.total), 0),
    }));
    return (
      <section>
        <h2>{name}</h2>
        {series.map(({ value, label }) => (
          <div className="distribution" key={label}>
            <span>{label}</span>
            <b>{value || "—"}</b>
            {value > 0 && (
              <progress
                aria-label={label}
                value={value}
                max={Math.max(...series.map((s) => s.value))}
              />
            )}
          </div>
        ))}
      </section>
    );
  }
  return (
    <>
      <div className="chartgrid">
        {panel("Prescription processing", {
          upload: "Uploaded",

          "manual-review": "Manual review",
          approve: "Plan approvals",
          reject: "Rejected",
        })}
        {panel("Guide activity", {
          view: "Guide views",
          audio: "Audio starts",
          reminder: "Reminder changes",
          taken: "Reported taken",
          missed: "Reported missed",
        })}
      </div>
      {panel("Visible events by language", languages, "language")}
    </>
  );
}
