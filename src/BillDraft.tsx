import type { Row } from "./api";
import { photoMatch, identity } from "./bill-match";
import { useState, type ReactNode } from "react";
import { fields, detectBill } from "./bills";
import { IndiaSearch } from "./IndiaSearch";
import { TriangleAlert } from "lucide-react";
type Line = ReturnType<typeof detectBill>[number];
function draft(id: number, line?: Line) {
  return {
    id,
    line,
    supply: !!line?.supply,
    ...fields(line?.productText || line?.text || ""),
    strength: "",
    maker: line?.maker || "",
  };
}
export function BillDraft({
  lines,
  packages,
  crop,
}: {
  packages: Row[];
  lines: Line[];
  crop: (l: Line) => ReactNode;
}) {
  const [items, set] = useState(() =>
    lines.filter((l) => l.candidate || l.supply).map((l, i) => draft(i, l)),
  );
  const [lookup, find] = useState<{ id: number; query: string }>();
  function change(id: number, patch: Partial<ReturnType<typeof draft>>) {
    find(undefined);
    set(items.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }
  return (
    <section>
      <h3>Bill draft</h3>
      <p>
        Check each entry against the image. Changes stay here until you leave or
        rescan. Strengths require manual entry. Supplies are separate from
        medicines.
      </p>
      {[false, true].map((supply) => {
        const group = items.filter((x) => x.supply === supply);
        return (
          <section key={String(supply)}>
            <h4>
              {supply ? "Supplies" : "Medicines"} ({group.length})
            </h4>
            {group.map(({ id, line, name, strength, form, maker }) => {
              const details = { name, strength, form, maker };
              const photo = photoMatch(details, packages);
              const query = [name.trim(), strength.trim()]
                .filter(Boolean)
                .join(" ");
              return (
                <article className="scanLine" key={id}>
                  <strong>
                    <TriangleAlert size={18} />
                    {line?.supply === supply ? line.reason : "Manual review"} ·
                    unverified
                  </strong>
                  {line && (
                    <>
                      {crop(line)}
                      <small>{line.text}</small>
                    </>
                  )}
                  <label>
                    {supply ? "Supply" : "Medicine name"}
                    <input
                      value={name}
                      maxLength={80}
                      onChange={(e) =>
                        change(id, { name: e.target.value, maker: "" })
                      }
                    />
                  </label>
                  {!supply && (
                    <>
                      <div className="row">
                        <label>
                          Form
                          <input
                            maxLength={70}
                            value={form}
                            onChange={(e) =>
                              change(id, { form: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Printed strength or volume
                          <input
                            value={strength}
                            maxLength={20}
                            onChange={(e) =>
                              change(id, { strength: e.target.value })
                            }
                          />
                        </label>
                      </div>
                      {line?.matches.length ? (
                        <small>
                          Catalogue word from original scan · {line.matches[0]}
                        </small>
                      ) : null}
                      {line?.numberHint && (
                        <strong>
                          Unverified{" "}
                          {line.numberHint.checked
                            ? "digit reading"
                            : "OCR text"}{" "}
                          · {line.numberHint.value}. Compare with the image
                          before entering a value.
                        </strong>
                      )}
                      <label>
                        Manufacturer for exact matching
                        <input
                          maxLength={120}
                          value={maker}
                          onChange={(e) =>
                            change(id, { maker: e.target.value })
                          }
                        />
                      </label>
                      {line?.makerNote && <strong>{line.makerNote}</strong>}
                      {line?.maker && maker === line.maker && (
                        <small>
                          Read from bill · {line.maker}. Check against the pack.
                        </small>
                      )}
                      {photo ? (
                        <Photos key={photo.id} item={photo} />
                      ) : (
                        <small>
                          {identity(details)
                            ? "No unique verified photograph for these details."
                            : "To find a photo, enter the brand, strength, form and manufacturer from the pack."}
                        </small>
                      )}
                      {!strength && (
                        <strong>
                          Enter strength or volume from the original if needed.
                          OCR can misread numbers.
                        </strong>
                      )}
                      <small>
                        Only send product text. Check the full name, form and
                        strength in search results.
                      </small>
                      <button
                        type="button"
                        disabled={name.trim().length < 2 || query.length > 100}
                        onClick={() =>
                          find(lookup?.id === id ? undefined : { id, query })
                        }
                      >
                        {lookup?.id === id
                          ? "Close results"
                          : "Search Indian catalogue · " + query}
                      </button>
                      {lookup?.id === id && (
                        <IndiaSearch
                          details={identity(details) ? details : undefined}
                          key={lookup.query}
                          query={lookup.query}
                        />
                      )}
                    </>
                  )}
                  <div className="row">
                    <button
                      type="button"
                      className="light"
                      onClick={() => change(id, { supply: !supply })}
                    >
                      {supply ? "Move to medicines" : "Move to supplies"}
                    </button>
                    <button
                      type="button"
                      className="light"
                      onClick={() => {
                        find(undefined);
                        set(items.filter((x) => x.id !== id));
                      }}
                    >
                      Remove
                    </button>
                  </div>
                </article>
              );
            })}
            <button
              type="button"
              className="light"
              onClick={() =>
                set([
                  ...items,
                  {
                    ...draft(Math.max(-1, ...items.map((x) => x.id)) + 1),
                    supply,
                  },
                ])
              }
            >
              {supply ? "Add supply" : "Add medicine"}
            </button>
          </section>
        );
      })}
    </section>
  );
}

function Photos({ item }: { item: Row }) {
  const [failed, fail] = useState<string[]>([]);
  const media = [
    ["Package", item.url],
    ["Tablet front", item.tablet?.published && item.tablet.front],
    ["Tablet back", item.tablet?.published && item.tablet.back],
  ];
  return (
    <section>
      <b>
        Matched library record · {item.brand_name} · {item.strength} ·{" "}
        {item.dosage_form} · {item.manufacturer}
      </b>
      {media.map(([label, url]) =>
        url && !failed.includes(url) ? (
          <figure key={label}>
            <a href={url} target="_blank" rel="noreferrer">
              <img
                style={{ width: "100%", maxHeight: 200, objectFit: "contain" }}
                src={url}
                alt={item.brand_name + " " + label}
                onError={() => fail((v) => [...v, url])}
              />
            </a>
            <figcaption>
              {label} · {label === "Package" ? item.credit : item.tablet.credit}
            </figcaption>
          </figure>
        ) : null,
      )}
      {!item.tablet?.published && <p>No verified loose tablet photos.</p>}
      {failed.length > 0 && <p>Photo unavailable. Refresh to renew access.</p>}
    </section>
  );
}
