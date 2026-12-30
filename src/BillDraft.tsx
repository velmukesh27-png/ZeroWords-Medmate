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
    ...fields(line?.text || ""),
    strength: "",
  };
}
export function BillDraft({
  lines,
  crop,
}: {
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
            {group.map(({ id, line, name, strength, form }) => {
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
                      onChange={(e) => change(id, { name: e.target.value })}
                    />
                  </label>
                  {!supply && (
                    <>
                      <div className="row">
                        <label>
                          Form
                          <input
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
                        <IndiaSearch key={lookup.query} query={lookup.query} />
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
