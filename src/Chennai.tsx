import { useEffect, useState } from "react";
import { chennai } from "./chennai-data";
import { api, type Row } from "./api";
import { matches, missingDetails, verified } from "./catalogue";
import { RefreshCw, Images } from "lucide-react";
type Group = (typeof chennai)[number];
type Links = Record<string, string>;
function Photograph({
  group,
  links,
  items,
  open,
}: {
  group: Group;
  links: Links;
  items: Row[];
  open: (name: string) => void;
}) {
  const [index, select] = useState(0),
    [broken, fail] = useState("");
  const p = group.photos[index],
    url = links[p.hash];
  const record = items.find(
    (m) =>
      m.photo === "pharmassist-v1/" + group.photos[0].hash + ".jpg" &&
      m.brand_name === group.product?.[0],
  );
  return (
    <section className="pack chennai-photo">
      {url && broken !== url ? (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          aria-label={"Enlarge " + group.label + " " + p.object}
        >
          <img
            loading="lazy"
            src={url}
            alt={group.label + " reference " + p.object}
            onError={() => fail(url)}
          />
        </a>
      ) : (
        <p role="alert">Image unavailable. Refresh photos.</p>
      )}
      <div className="row">
        <h2>{group.label}</h2>
        <small>{p.object}</small>
      </div>
      {group.photos.length > 1 && (
        <div
          className="photo-views"
          role="group"
          aria-label={group.label + " views"}
        >
          {group.photos.map((f, j) => (
            <button
              key={f.hash}
              className="light"
              aria-pressed={index === j}
              onClick={() => select(j)}
            >
              Photo {j + 1}
            </button>
          ))}
        </div>
      )}
      {index === 0 && record && (
        <small>
          {[record.brand_name, record.generic_name, record.strength]
            .filter(Boolean)
            .join(" · ")}
        </small>
      )}{" "}
      {record && index === 0 ? (
        <button className="light" onClick={() => open(record.brand_name)}>
          {verified(record)
            ? "View verified package"
            : missingDetails(record).length
              ? "View incomplete reference"
              : "View pending package"}
        </button>
      ) : (
        <small>Reference photo only</small>
      )}
    </section>
  );
}
export function Chennai({
  query,
  items,
  open,
}: {
  query: string;
  items: Row[];
  open: (name: string) => void;
}) {
  const [links, set] = useState<Links>({}),
    [status, update] = useState("loading"),
    [attempt, retry] = useState(0),
    [limit, more] = useState(12);
  useEffect(() => {
    let active = true;
    async function get() {
      update("loading");
      try {
        const response = await api("chennai");
        if (active) {
          set(response.links);
          update("ready");
        }
      } catch {
        if (active) update("error");
      }
    }
    void get();
    const timer = setInterval(get, 8 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [attempt]);
  useEffect(() => more(12), [query]);
  const groups = chennai.filter(
    (g) =>
      matches([g.label, ...(g.product || [])].join(" "), query) ||
      g.photos.some(
        (p) => p.object.toLowerCase() === query.trim().toLowerCase(),
      ),
  );
  const count = chennai.reduce((n, g) => n + g.photos.length, 0);
  return (
    <>
      <section className="india-intro">
        <div className="row">
          <Images aria-hidden="true" />
          <h2>Chennai blister packs</h2>
        </div>
        <p>
          {count} photographs across {chennai.length} source labels. Tap a photo
          to enlarge.
        </p>
        <p>
          Used packs may be torn or mislabelled. Compare against the original
          packaging. Only a reviewed package can be used in a plan.
        </p>
        <small>
          Kapilesh N, Tharaka P, Eesha C, Rekha D and Bhargavi R ·{" "}
          <a
            href="https://doi.org/10.17632/zbnhmbbymd.1"
            target="_blank"
            rel="noreferrer"
          >
            Pharmassist Dataset v1
          </a>
          , Mendeley Data (2026) ·{" "}
          <a
            href="https://creativecommons.org/licenses/by/4.0/"
            target="_blank"
            rel="noreferrer"
          >
            CC BY 4.0
          </a>
          . Selected, resized, oriented and re-encoded. Each image shows its
          source ID.
        </small>
      </section>
      <div className="row">
        <span role="status">
          {status === "loading"
            ? "Loading photos…"
            : groups.length +
              (groups.length === 1 ? " matching label" : " matching labels")}
        </span>
        <button
          className="light"
          disabled={status === "loading"}
          onClick={() => retry(attempt + 1)}
        >
          <RefreshCw />
          Refresh photos
        </button>
      </div>
      {status === "error" && (
        <p role="alert">Could not load photos. Refresh or sign in again.</p>
      )}
      {status === "ready" && Object.keys(links).length < count && (
        <p role="alert">Some photos are unavailable. Try refreshing.</p>
      )}
      {Object.keys(links).length > 0 && (
        <div className="pack-grid">
          {groups.slice(0, limit).map((g) => (
            <Photograph
              key={g.label}
              group={g}
              items={items}
              links={links}
              open={open}
            />
          ))}
        </div>
      )}
      {groups.length > limit && status === "ready" && (
        <button onClick={() => more(limit + 12)}>Show more labels</button>
      )}
    </>
  );
}
