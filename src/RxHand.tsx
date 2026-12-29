import { useEffect, useState } from "react";
import { api } from "./api";
type Archive = { rows: [string, string, string][]; urls: string[] };
export function RxHand({
  query,
  compact = false,
}: {
  query: string;
  compact?: boolean;
}) {
  const [archive, set] = useState<Archive>(),
    [error, fail] = useState(false),
    [attempt, retry] = useState(0),
    [limit, more] = useState(12);
  useEffect(() => {
    let active = true;
    fail(false);
    api("rxhand")
      .then((x) => {
        if (active) set(x);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  useEffect(() => more(12), [query]);
  const term = query.trim().toLowerCase();
  const found = archive?.rows
    .map(([name, label, split], i) => ({ name, label, split, i }))
    .filter(
      (x) =>
        x.label.toLowerCase().includes(term) && (!compact || term.length >= 2),
    )
    .sort(
      (a, b) =>
        Number(b.label.toLowerCase() === term) -
        Number(a.label.toLowerCase() === term),
    );
  return (
    <section>
      <h3>RxHandBD · Handwriting examples</h3>
      <p>
        Compare writing styles only. Labels include clinical terms and may
        contain errors. Check the original prescription before selecting a
        medicine.
      </p>
      <small>
        <a
          href="https://data.mendeley.com/datasets/dsb5r6vskg/3"
          target="_blank"
          rel="noreferrer"
        >
          Md Masudul Islam, Mendeley Data V3 (2026)
        </a>{" "}
        · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> ·
        Resized word crops
      </small>
      {error ? (
        <button type="button" onClick={() => retry(attempt + 1)}>
          Reload handwriting images
        </button>
      ) : !archive || !found ? (
        <p>Loading examples…</p>
      ) : compact && term.length < 2 ? (
        <p>Enter at least two letters above.</p>
      ) : (
        <>
          <p role="status">
            {found.length} matches across {archive.rows.length} examples
          </p>
          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit,minmax(min(158px,100%),1fr))",
              gap: 12,
            }}
          >
            {found
              .slice(0, compact ? 4 : limit)
              .map(({ name, label, split, i }) => (
                <div key={name} style={{ textAlign: "center", minWidth: 0 }}>
                  <div
                    style={{
                      width: 160,
                      maxWidth: "100%",
                      aspectRatio: "1",
                      overflow: "hidden",
                      margin: "auto",
                      position: "relative",
                      borderRadius: 12,
                    }}
                  >
                    <img
                      src={archive.urls[Math.floor(i / 64)]}
                      alt={"Handwriting sample " + name}
                      onError={() => fail(true)}
                      style={{
                        position: "absolute",
                        width: "800%",
                        maxWidth: "none",
                        height: "800%",
                        left: -(i % 8) * 100 + "%",
                        top: -(Math.floor(i / 8) % 8) * 100 + "%",
                      }}
                    />
                  </div>
                  <b>{label}</b>
                  <br />
                  <small>
                    {name} · {split}
                  </small>
                </div>
              ))}
          </div>
          {!compact && found.length > limit && (
            <button type="button" onClick={() => more(limit + 12)}>
              More examples
            </button>
          )}
        </>
      )}
    </section>
  );
}
