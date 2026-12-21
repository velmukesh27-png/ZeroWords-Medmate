import { useEffect, useState, useMemo } from "react";
import { filterIndia, relatedPackage, type IndianBrand } from "./india";
import type { Row } from "./api";
export function IndianBrands({
  query,
  items,
  open,
}: {
  query: string;
  items: Row[];
  open: (id: string) => void;
}) {
  const [data, set] = useState<{ brands: IndianBrand[]; version: string }>();
  const [failed, fail] = useState(false),
    [attempt, retry] = useState(0),
    [form, select] = useState(""),
    [limit, more] = useState(18);
  useEffect(() => {
    const c = new AbortController();
    fetch("/india-brands.json", { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((v) => {
        if (!Array.isArray(v.brands)) throw Error();
        set(v);
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [attempt]);
  useEffect(() => more(18), [query, form]);
  const forms = useMemo(
    () => [...new Set(data?.brands.map((b) => b.form))].sort(),
    [data],
  );
  const results = useMemo(
    () => filterIndia(data?.brands || [], query, form),
    [data, query, form],
  );
  if (failed)
    return (
      <section role="alert">
        Could not load Indian brands.
        <button
          onClick={() => {
            fail(false);
            retry(attempt + 1);
          }}
        >
          Retry
        </button>
      </section>
    );
  if (!data) return <p role="status">Loading Indian brands…</p>;
  return (
    <>
      <section className="india-intro">
        <h2>Indian brands</h2>
        <p>
          {data.brands.length.toLocaleString("en-IN")} reference entries ·{" "}
          {data.version}
        </p>
        <p>
          Check the current pack before use. Only packages reviewed in the
          Packages tab can be selected for a plan.
        </p>
        <small>
          Medicine compositions from{" "}
          <a
            href="https://medicinenutri.com/data/"
            target="_blank"
            rel="noreferrer"
          >
            medicinenutri.com
          </a>{" "}
          (Satya Babu),{" "}
          <a
            href="https://creativecommons.org/licenses/by/4.0/"
            target="_blank"
            rel="noreferrer"
          >
            CC BY 4.0
          </a>
          . Sorted and reformatted for search.
        </small>
      </section>
      <div className="row">
        <select
          value={form}
          aria-label="Filter by dosage form"
          onChange={(e) => select(e.target.value)}
        >
          <option value="">All forms</option>
          {forms.map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <span role="status">
          {Math.min(limit, results.length)} of {results.length} matches
        </span>
      </div>
      {!results.length && (
        <section>
          No matching brands. Try the ingredient name or clear the form filter.
        </section>
      )}
      <div className="pack-grid">
        {results.slice(0, limit).map((row) => {
          const photo = relatedPackage(row, items, data.version);
          return (
            <section className="pack india-card" key={row.url}>
              <small>{row.form}</small>
              <h2>{row.brand}</h2>
              <div>{row.maker || "⚠ Maker missing from source"}</div>
              <ul>
                {row.ingredients.map((i, index) => (
                  <li key={index}>
                    {i.name} <b>{i.strength || "⚠ Strength missing"}</b>
                  </li>
                ))}
              </ul>
              {photo?.url && (
                <button
                  className="light"
                  onClick={() => open(photo.brand_name)}
                >
                  <img alt="" src={photo.url} />
                  See package and review status
                </button>
              )}
              <a href={row.url} target="_blank" rel="noreferrer">
                View source ↗
              </a>
            </section>
          );
        })}
      </div>
      {results.length > limit && (
        <button onClick={() => more(limit + 18)}>Show more brands</button>
      )}
    </>
  );
}
