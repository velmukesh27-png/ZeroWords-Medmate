import type { Identity } from "./bill-match";
import { useEffect, useState } from "react";
import { api } from "./api";
const sources: Record<number, string> = {
  173753: "PAN.pdf",
  173578: "PAN.pdf",
  173579: "PAN%20D.pdf",
};
type Result = {
  exact?: [string, string, string, string, number];
  items: [string, string, string, string, number][];
  forms: string[];
  total: number;
  count: number;
};
export function IndiaSearch({
  query,
  details,
}: {
  query: string;
  details?: Identity;
}) {
  const [form, select] = useState(""),
    [page, go] = useState({ key: "", offset: 0 }),
    [retry, again] = useState(0);
  const q = query.trim(),
    key = JSON.stringify([q, form, details]),
    offset = page.key === key ? page.offset : 0;
  const [response, set] = useState<{
    key: string;
    offset: number;
    data?: Result;
    error?: boolean;
  }>();
  const current =
    response?.key === key && response.offset === offset ? response : undefined;
  const valid = q.length >= 2 && q.length <= 100;
  useEffect(() => {
    if (!valid) return;
    let live = true;
    const timer = setTimeout(
      () =>
        api("india", { query: q, form, offset, details })
          .then((data) => {
            if (live) set({ key, offset, data });
          })
          .catch(() => {
            if (live) set({ key, offset, error: true });
          }),
      400,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, valid, q, form, offset, retry]);
  const data = current?.data;
  return (
    <>
      <section className="india-intro">
        <h2>Indian medicine catalogue</h2>
        <p>215,687 reference entries · June 2025 snapshot</p>
        <p>
          For staff research only. Check the exact strength, formulation and
          manufacturer on the current pack. Only verified packages can be used
          for plans.
        </p>
        <small>
          Filtered from{" "}
          <a
            href="https://www.kaggle.com/datasets/rishgeeky/indian-pharmaceutical-products"
            target="_blank"
            rel="noreferrer"
          >
            Indian Pharmaceutical Products
          </a>{" "}
          by Rishabh Sharma ·{" "}
          <a
            href="https://opensource.org/license/mit"
            target="_blank"
            rel="noreferrer"
          >
            MIT
          </a>
          . Excludes flagged discontinued products, incomplete entries,
          conflicts and duplicate presentations.
        </small>
      </section>
      {data && details && !form && !offset && (
        <section className="scanLine">
          {data.exact ? (
            <>
              <b>One catalogue record matches all four fields</b>
              <span>
                {data.exact[0]} · {data.exact[1]} · {data.exact[3]} · #
                {data.exact[4]}
              </span>
            </>
          ) : (
            <b>No unique exact catalogue match</b>
          )}
          <small>
            Broader search results below may include other products.
          </small>
        </section>
      )}
      {response?.data && (
        <label>
          Dosage form{" "}
          <select
            value={form}
            onChange={(e) => {
              select(e.target.value);
              go({ key: "", offset: 0 });
            }}
          >
            <option value="">All forms</option>
            {response.data.forms.map((f) => (
              <option value={f} key={f}>
                {f}
              </option>
            ))}
          </select>
        </label>
      )}
      {!valid ? (
        <p>
          Enter 2–100 characters above. Try Dolo 650 or Meftal 250. Use medicine
          terms only, without patient details.
        </p>
      ) : current?.error ? (
        <section role="alert">
          Catalogue unavailable.{" "}
          <button
            onClick={() => {
              set(undefined);
              again(retry + 1);
            }}
          >
            Retry
          </button>
        </section>
      ) : !data ? (
        <p role="status">Searching Indian catalogue…</p>
      ) : (
        <>
          <div className="row">
            <p role="status">
              {data.count
                ? offset +
                  1 +
                  "–" +
                  (offset + data.items.length) +
                  " of " +
                  data.count.toLocaleString("en-IN") +
                  " results"
                : "No results. Check spelling or remove a filter."}
            </p>
            {offset > 0 && (
              <button
                className="light"
                onClick={() => go({ key, offset: offset - 24 })}
              >
                Previous
              </button>
            )}
            {offset + 24 < data.count && (
              <button onClick={() => go({ key, offset: offset + 24 })}>
                Next
              </button>
            )}
          </div>
          <div className="pack-grid">
            {data.items.map(([brand, maker, type, ingredients, id]) => (
              <section className="pack" key={id}>
                <h3>{brand}</h3>
                <span>
                  {maker} · {type}
                </span>
                <p>{ingredients}</p>
                {sources[id] && (
                  <a
                    href={
                      "https://www.alkemlabs.com/pdf/adverse/" + sources[id]
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    Alkem product information · composition cross-checked online
                  </a>
                )}
                <small>Source record {id} · Reference only</small>
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
