import { useEffect, useState } from "react";
import { api } from "./api";
type Reference = { rows: [string, string, string, string][]; urls: string[] };
export function PillReference({ query }: { query: string }) {
  const [data, set] = useState<Reference>(),
    [failed, fail] = useState(false),
    [attempt, retry] = useState(0),
    [limit, more] = useState(12);
  useEffect(() => {
    let live = true;
    fail(false);
    api("nlm")
      .then((d) => {
        if (live) set(d);
      })
      .catch(() => {
        if (live) fail(true);
      });
    const timer = setTimeout(() => retry((v) => v + 1), 27 * 60 * 1000);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [attempt]);
  useEffect(() => more(12), [query]);
  const terms = query.trim().toLowerCase().split(/\s+/);
  const matches = data?.rows
    .map(([name, code, rx, file], i) => ({ name, code, rx, file, i }))
    .filter(({ name, code, rx }) =>
      terms.every((t) =>
        (name + " " + code + " " + code.replaceAll("-", "") + " " + rx)
          .toLowerCase()
          .includes(t),
      ),
    );
  return (
    <section>
      <h3>US tablet and capsule photos</h3>
      <p>
        <b>Courtesy of the U.S. National Library of Medicine</b>
      </p>
      <p>
        Archived US products. These photos may be outdated or inaccurate. Use
        for reference only. A similar appearance or name cannot verify an Indian
        product. Photos here cannot be assigned to patients.
      </p>
      <a
        target="_blank"
        rel="noreferrer"
        href="https://datadiscovery.nlm.nih.gov/Chemicals-and-Drugs/Computational-Photography-Project-for-Pill-Identif/5jdf-gdqh"
      >
        NLM RxIMAGE archive
      </a>
      {failed ? (
        <button type="button" onClick={() => retry((v) => v + 1)}>
          Reload reference photos
        </button>
      ) : !data || !matches ? (
        <p>Loading photos…</p>
      ) : (
        <>
          <p role="status">
            {matches.length} matches across {data.rows.length} photographs
          </p>
          <div className="pack-grid">
            {matches.slice(0, limit).map(({ name, code, rx, file, i }) => (
              <section key={file} className="pack">
                <div
                  style={{
                    position: "relative",
                    overflow: "hidden",
                    width: "100%",
                    maxWidth: 300,
                    aspectRatio: "5/4",
                    margin: "auto",
                    borderRadius: 12,
                  }}
                >
                  <img
                    alt={name + " · US reference " + code}
                    src={data.urls[Math.floor(i / 64)]}
                    onError={() => fail(true)}
                    style={{
                      position: "absolute",
                      width: "800%",
                      height: "800%",
                      maxWidth: "none",
                      maxHeight: "none",
                      left: -(i % 8) * 100 + "%",
                      top: -(Math.floor(i / 8) % 8) * 100 + "%",
                      padding: 0,
                      borderRadius: 0,
                    }}
                  />
                </div>
                <strong>{name}</strong>
                <small>
                  NDC {code} · RxCUI {rx}
                </small>
              </section>
            ))}
          </div>
          {limit < matches.length && (
            <button type="button" onClick={() => more(limit + 12)}>
              Show more photos
            </button>
          )}
        </>
      )}
    </section>
  );
}
