import { IndianPhotos } from "./IndianPhotos";
import { LayoutReview } from "./LayoutReview";
import { IndiaSearch } from "./IndiaSearch";
import { PillReference } from "./PillReference";
import { RxHand } from "./RxHand";
import { TabletPhotos } from "./TabletPhotos";
import { chennai } from "./chennai-data";
import { Chennai } from "./Chennai";
import { IndianBrands } from "./IndianBrands";
import { useEffect, useState, useMemo } from "react";
import { BookOpen, Package, Search, ShieldCheck } from "lucide-react";
import type { Props, Row } from "./api";
import { matches, missingDetails, verified, type Concept } from "./catalogue";
import "./library.css";

function Reference({ query }: { query: string }) {
  const [data, set] = useState<{ records: Concept[]; fetched: string }>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/rxnorm.json", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((v) => {
        if (!Array.isArray(v.records)) throw Error();
        set(v);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, []);
  const rows = useMemo(
    () =>
      query.trim().length >= 2
        ? data?.records.filter(
            ([code, name]) =>
              code === query.trim() || matches(name, query, true),
          )
        : [],
    [data, query],
  );
  return (
    <section className="reference">
      <h2>Drug reference</h2>
      <p>
        US RxNorm names, strengths and forms. These entries do not confirm local
        availability or a package match.
      </p>
      {failed ? (
        <p role="alert">Reference unavailable. Reload and try again.</p>
      ) : !data ? (
        <p role="status">Loading reference…</p>
      ) : (
        <>
          <small>
            {data.records.length.toLocaleString("en-IN")} entries · Snapshot{" "}
            {data.fetched}
          </small>
          <p role="status">
            {query.trim().length < 2
              ? "Enter at least two characters. Try metformin 500 mg."
              : rows?.length
                ? "Showing " +
                  Math.min(40, rows.length) +
                  " of " +
                  rows.length +
                  " matches"
                : "No matches. Try the generic name."}
          </p>
          {query.toLowerCase().includes("paracetamol") && (
            <p>Includes acetaminophen, the US name for paracetamol.</p>
          )}
          <ul>
            {rows?.slice(0, 40).map(([id, name]) => (
              <li key={id}>
                {name}
                <small>RxCUI {id}</small>
              </li>
            ))}
          </ul>
        </>
      )}
      <small>
        Source ·{" "}
        <a
          href="https://lhncbc.nlm.nih.gov/RxNav/TermsofService.html"
          target="_blank"
          rel="noreferrer"
        >
          RxNorm API terms
        </a>
        . Public data from the US National Library of Medicine, NIH, HHS. The
        library does not endorse this application or take responsibility for it.
      </small>
    </section>
  );
}
const sourceLabels = new Map(
  chennai.map((g) => ["pharmassist-v1/" + g.photos[0].hash + ".jpg", g.label]),
);
function Card({
  m,
  run,
  canReview,
}: {
  m: Row;
  run: Props["run"];
  canReview: boolean;
}) {
  const [loaded, set] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const ready = m.url && loaded === m.url,
    approved = verified(m);
  const missing = missingDetails(m);
  const label = sourceLabels.get(m.photo);
  const title = [m.brand_name, m.strength].join(" ");
  const test =
    m.brand_name?.startsWith("QA ") && m.manufacturer === "MedMate QA";
  return (
    <section className="pack">
      {m.url && error !== m.url ? (
        <a
          href={m.url}
          target="_blank"
          rel="noreferrer"
          aria-label={"Enlarge " + title}
        >
          <img
            loading="lazy"
            src={m.url}
            alt={title + " package"}
            onLoad={() => set(m.url)}
            onError={() => fail(m.url)}
          />
        </a>
      ) : (
        <p role="alert">Photo unavailable. Refresh before review.</p>
      )}
      <strong className={approved ? "confirmed" : ""}>
        {test
          ? "Retired test record"
          : approved
            ? "Verified"
            : missing.length
              ? "Incomplete reference"
              : "Awaiting review"}
      </strong>
      <h2>{title}</h2>
      <div>{[m.generic_name, m.dosage_form].filter(Boolean).join(" · ")}</div>
      {label && (
        <small>
          Chennai dataset · {label} ·{" "}
          {chennai.find((g) => g.label === label)?.photos[0].object} · Check
          against Photo 1
        </small>
      )}
      {missing.length > 0 && (
        <p>Review blocked. Missing {missing.join(", ")}.</p>
      )}
      {m.manufacturer && <small>{m.manufacturer}</small>}
      <details>
        <summary>Photo source and rights</summary>
        {/^https?:\/\//i.test(m.source) && (
          <a href={m.source} target="_blank" rel="noreferrer">
            Original source
          </a>
        )}
        <p>{m.credit}</p>
        <small>{m.licence}</small>
      </details>
      {approved && !test && (
        <TabletPhotos m={m} run={run} pharmacist={canReview} ready={!!ready} />
      )}
      {canReview && !missing.length && !approved && !test && (
        <form
          key={m.photo}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!ready || busy) return;
            wait(true);
            try {
              await run("verify", { id: m.id });
            } finally {
              wait(false);
            }
          }}
        >
          <label>
            <input required type="checkbox" disabled={!ready} /> I checked the
            exact product, strength, form and manufacturer against the package.
          </label>
          <button disabled={!ready || busy}>
            <ShieldCheck />
            Confirm package match
          </button>
        </form>
      )}
    </section>
  );
}
export function Library({ state, run }: Pick<Props, "state" | "run">) {
  const [mode, switchMode] = useState("packages"),
    [filter, change] = useState("all"),
    [query, search] = useState(""),
    [limit, more] = useState(12);
  const items: Row[] = (state.library || []).filter(
    (m: Row) => m.manufacturer !== "MedMate QA",
  );
  const results = items.filter(
    (m) =>
      (filter === "all" ||
        (filter === "reviewable"
          ? sourceLabels.has(m.photo) &&
            !verified(m) &&
            !missingDetails(m).length
          : filter === "incomplete"
            ? missingDetails(m).length > 0
            : filter === "chennai"
              ? sourceLabels.has(m.photo)
              : verified(m) === (filter === "verified"))) &&
      matches(
        [
          m.generic_name,
          m.brand_name,
          m.strength,
          m.dosage_form,
          m.manufacturer,
          m.barcode,
          sourceLabels.get(m.photo),
        ].join(" "),
        query,
      ),
  );
  return (
    <div className="catalog">
      <div className="row">
        <button
          className="light"
          aria-pressed={mode === "packages"}
          onClick={() => switchMode("packages")}
        >
          <Package />
          Packages ({items.length})
        </button>
        <button
          className="light"
          aria-pressed={mode === "chennai"}
          onClick={() => switchMode("chennai")}
        >
          Chennai photos
        </button>
        <button
          type="button"
          aria-pressed={mode === "indianPhotos"}
          className="light"
          onClick={() => {
            search("");
            switchMode("indianPhotos");
          }}
        >
          Indian photo references
        </button>
        <button
          className="light"
          aria-pressed={mode === "products"}
          onClick={() => {
            search("");
            switchMode("products");
          }}
        >
          Indian catalogue
        </button>
        <button
          className="light"
          aria-pressed={mode === "india"}
          onClick={() => switchMode("india")}
        >
          Indian brands
        </button>{" "}
        <button
          className="light"
          aria-pressed={mode === "rx"}
          onClick={() => switchMode("rx")}
        >
          <BookOpen />
          US drug reference
        </button>
        <button
          className="light"
          aria-pressed={mode === "hand"}
          onClick={() => {
            search("");
            switchMode("hand");
          }}
        >
          Handwriting
        </button>
        <button
          className="light"
          aria-pressed={mode === "nlm"}
          onClick={() => {
            search("");
            switchMode("nlm");
          }}
        >
          Tablet photos
        </button>
        <button
          type="button"
          className="light"
          aria-pressed={mode === "layout"}
          onClick={() => switchMode("layout")}
        >
          Scan lab
        </button>
        <button
          type="button"
          className="light"
          aria-pressed={mode === "bills"}
          onClick={() => switchMode("bills")}
        >
          Pharmacy bills
        </button>
      </div>
      {mode !== "bills" && mode !== "layout" && (
        <label className="find">
          <Search />
          <input
            type="search"
            aria-label="Search medicine catalogue"
            value={query}
            placeholder={
              mode === "indianPhotos"
                ? "Search photo name or source"
                : mode === "products"
                  ? "Brand, ingredient or manufacturer"
                  : mode === "nlm"
                    ? "Search name, strength, NDC or RxCUI"
                    : mode === "hand"
                      ? "Search a handwritten word"
                      : mode === "chennai"
                        ? "Search a photo label, e.g. Dolo 650"
                        : mode === "india"
                          ? "Try Dolo 650, paracetamol or Cipla"
                          : mode === "rx"
                            ? "Generic name, strength or RxCUI"
                            : "Name, strength, brand or barcode"
            }
            onChange={(e) => {
              search(e.target.value);
              more(12);
            }}
          />
        </label>
      )}
      {mode === "indianPhotos" ? (
        <IndianPhotos query={query} />
      ) : mode === "bills" ? (
        <LayoutReview key="bill" bill packages={items} />
      ) : mode === "layout" ? (
        <LayoutReview />
      ) : mode === "products" ? (
        <IndiaSearch query={query} />
      ) : mode === "nlm" ? (
        <PillReference query={query} />
      ) : mode === "hand" ? (
        <RxHand query={query} />
      ) : mode === "chennai" ? (
        <Chennai
          query={query}
          items={items}
          open={(name) => {
            change("all");
            more(12);
            search(name);
            switchMode("packages");
          }}
        />
      ) : mode === "india" ? (
        <IndianBrands
          query={query}
          items={items}
          open={(name) => {
            change("all");
            search(name);
            switchMode("packages");
          }}
        />
      ) : mode === "rx" ? (
        <Reference query={query} />
      ) : (
        <>
          <div className="row">
            <select
              aria-label="Package status"
              value={filter}
              onChange={(e) => {
                change(e.target.value);
                more(12);
              }}
            >
              <option value="all">All packages</option>
              <option value="chennai">
                Chennai packages (
                {items.filter((m) => sourceLabels.has(m.photo)).length})
              </option>
              <option value="reviewable">
                Chennai awaiting pharmacist review
              </option>
              <option value="incomplete">Incomplete references</option>
              <option value="verified">Verified</option>
              <option value="pending">Unverified</option>
            </select>
            <span role="status">
              {results.length} shown in search · {items.filter(verified).length}{" "}
              verified in library
            </span>
          </div>
          {!results.length && (
            <section>
              No matching packages. Check the drug reference for names and
              strengths.
            </section>
          )}
          <div className="pack-grid">
            {results.slice(0, limit).map((m) => (
              <Card
                key={m.id}
                m={m}
                run={run}
                canReview={state.role === "pharmacist"}
              />
            ))}
          </div>
          {results.length > limit && (
            <button onClick={() => more(limit + 12)}>Show more packages</button>
          )}
        </>
      )}
    </div>
  );
}
