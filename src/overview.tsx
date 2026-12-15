import { useState } from "react";
import { type Row, day } from "./api";
import { Summary } from "./clinical";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
export function Overview({ state }: { state: Row }) {
  const [days, range] = useState(7),
    [hover, pick] = useState<number | null>(null);
  const series = Array.from({ length: days }, (_, i) => {
    const d = day(i - days + 1);
    return {
      date: d,
      total: state.growth
        .filter((v: Row) => v.day <= d)
        .reduce((s: number, r: Row) => s + Number(r.total), 0),
    };
  });
  const current = series[hover ?? days - 1],
    total = state.accounts.length;
  const points = series.map((v, i) => [
    10 + (i * 400) / (days - 1),
    119 - (103 * v.total) / Math.max(total, 1),
  ]);
  return (
    <>
      <Summary
        items={[
          ["Registered", total],
          ["Analytics opt-ins", state.consenting],
          [
            "New in " + days + " days",
            total -
              state.growth
                .filter((v: Row) => v.day < series[0].date)
                .reduce((s: number, r: Row) => s + Number(r.total), 0),
          ],
        ]}
      />
      <div className="chartgrid">
        <section>
          <div className="row">
            <h2>Account growth</h2>
            <select
              aria-label="Growth range"
              value={days}
              onChange={(e) => {
                pick(null);
                range(+e.target.value);
              }}
            >
              <option value="7">7 days</option>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
            </select>
          </div>
          <small aria-live="polite">
            {current.date} · {current.total} accounts
          </small>
          <svg viewBox="0 0 420 135" width="100%" aria-label="Account growth">
            <defs>
              <linearGradient id="area" x2="0" y2="1">
                <stop stopColor="#8864ff" stopOpacity=".3" />
                <stop offset="1" stopColor="#8864ff" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[16, 50, 84, 119].map((y) => (
              <path
                d={"M10 " + y + "h400"}
                key={y}
                stroke="#e7e6f3"
                strokeDasharray="4 4"
              />
            ))}
            <polygon
              fill="url(#area)"
              points={"10,120 " + points.join(" ") + " 410,120"}
            />
            <polyline
              points={points.join(" ")}
              stroke="#6441db"
              strokeWidth="3"
              fill="none"
            />
            {points.map(([x, y], i) => (
              <g key={i}>
                <circle
                  cx={x}
                  cy={y}
                  r={i === (hover ?? days - 1) ? 5 : days === 7 ? 3 : 0}
                  fill="#6441db"
                />
                <rect
                  x={x - 200 / days}
                  width={400 / days + 2}
                  height="135"
                  fill="transparent"
                  onPointerMove={() => pick(i)}
                />
              </g>
            ))}
          </svg>
          <input
            aria-label="Inspect chart day"
            type="range"
            min={0}
            max={days - 1}
            value={hover ?? days - 1}
            onChange={(e) => pick(+e.target.value)}
          />
        </section>
        <section>
          <h2>Account mix</h2>
          {["patient", "pharmacist", "caregiver", "administrator"].map(
            (r, i) => {
              const count = state.accounts.filter(
                (q: Row) => q.role === r,
              ).length;
              return (
                <div className="distribution" key={r}>
                  <span>{r}</span>
                  <b>{count}</b>
                  <progress aria-label={r} value={count} max={total} />
                </div>
              );
            },
          )}
        </section>
      </div>
      <section className="providers">
        <h2>Provider configuration</h2>
        {Object.entries(state.providers || {}).map(([name, value]) => (
          <p key={name}>
            {name}
            <strong>{String(value)}</strong>
          </p>
        ))}
      </section>
    </>
  );
}
