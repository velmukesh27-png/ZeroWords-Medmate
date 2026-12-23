import { ScanReview } from "./ScanReview";
import { Library } from "./Library";
import { verified } from "./catalogue";
import { Preview, Handoff, Summary } from "./clinical";

import { Narration } from "./narration";

import { config, day } from "./api";
import "./workspace.css";
import { Bottle, Sticker } from "./visual";
import { useState, useEffect, useRef } from "react";
import { languages, read, type Props, type Row } from "./api";
function PlanCheck({ library }: { library: Row[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [data, set] = useState<Record<string, string>>({});
  useEffect(() => {
    const form = ref.current!.closest("form")!;
    const refresh = () =>
      set(Object.fromEntries(new FormData(form)) as Record<string, string>);
    refresh();
    form.addEventListener("input", refresh);
    form.addEventListener("load-sample", refresh);
    return () => {
      form.removeEventListener("input", refresh);
      form.removeEventListener("load-sample", refresh);
    };
  }, []);
  const item = library.find(
    (g) => g.id === data.medicine && g.checked && g.verification_status,
  );
  const training =
    config.demo &&
    item?.brand_name === "Training only" &&
    !item.url &&
    /^Sample [ABC]$/.test(item.generic_name);
  return (
    <div className="planCheck" ref={ref}>
      <strong>Check against the original prescription</strong>
      {item && (
        <div className="row">
          {item.url ? (
            <img src={item.url} width="96" alt="Verified package" />
          ) : training ? (
            <Bottle name={item.generic_name} />
          ) : (
            <span>Package photo unavailable</span>
          )}
          <div>
            <b>
              {item.generic_name} · {item.strength} · {item.dosage_form}
            </b>
            <p>
              {item.brand_name} · {item.manufacturer}
            </p>
          </div>
          {training && (
            <button
              type="button"
              className="light"
              onClick={(e) => {
                const label = e.currentTarget
                  .querySelector("svg")!
                  .cloneNode(true) as SVGElement;
                label.id = "printSticker";
                document.body.append(label);
                try {
                  window.print();
                } finally {
                  label.remove();
                }
              }}
            >
              <Sticker name={item.generic_name} />
              Print demo sticker
            </button>
          )}
        </div>
      )}
      <p>
        {data.dose || "Dose pending"} · {data.route || "Route pending"} · Once
        daily · {data.time || "—"} IST
      </p>
      <p>
        Food · {data.food || "—"} · Start {data.start || "—"} ·{" "}
        {data.days || "—"} days
      </p>
      <small>
        Hold for clarification if the package differs or the prescription
        includes exceptions, changing doses or multiple daily times.
      </small>
    </div>
  );
}
function Fields({ names }: { names: string }) {
  return names.split(" ").map((n) => (
    <label key={n}>
      {n}
      <input
        required={n !== "barcode"}
        name={n}
        type={n === "source" ? "url" : "text"}
      />
    </label>
  ));
}
function ImageInput() {
  const [camera, toggle] = useState(false);
  return (
    <>
      <button type="button" className="light" onClick={() => toggle(!camera)}>
        {camera ? "Use gallery" : "Use camera"}
      </button>
      <input
        capture={camera ? "environment" : undefined}
        aria-label="Choose image"
        required
        type="file"
        accept="image/jpeg,image/png,image/webp"
        name="image"
      />
    </>
  );
}
export function Records({ state, run, page }: Props) {
  const [search, set] = useState("");
  const [filter, change] = useState("all");
  const queue: Row[] = state.queue || [],
    cases = state.cases || {};
  const results = queue
    .filter(
      (q) =>
        (filter === "all" || q.status === filter) &&
        (q.id + " " + cases[q.id]?.person).includes(search),
    )
    .sort(
      (a, b) => Number(b.status === "pending") - Number(a.status === "pending"),
    );
  const library = page === "Library",
    patient = page === "Prescriptions";
  return (
    <>
      {library && state.role === "administrator" && (
        <details>
          <summary>Register a new package</summary>
          <Upload patient={false} library run={run} />
        </details>
      )}
      {patient && <Upload patient library={false} run={run} />}
      {library && <Library state={state} run={run} />}
      {!patient && !library && (
        <>
          <Summary
            items={[
              [
                "Patients",
                new Set(Object.values(cases).map((q: any) => q.person)).size,
              ],
              ["Pending", queue.filter((q) => q.status === "pending").length],
              ["Approved", queue.filter((q) => q.status === "approved").length],
            ]}
          />
          <div className="filterbar">
            <input
              type="search"
              aria-label="Search cases"
              placeholder="Find patient or prescription ID"
              onChange={(e) => set(e.target.value.trim().toLowerCase())}
            />
            <select
              aria-label="Filter queue"
              onChange={(e) => change(e.target.value)}
            >
              <option value="all">All records</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
            </select>
          </div>
        </>
      )}
      {!library && !results.length && (
        <section>No matching prescriptions</section>
      )}
      {!library &&
        results.map((q: Row) => (
          <section key={q.id} className="case">
            {cases[q.id] && <small>Patient · {cases[q.id].person}</small>}
            <h2>
              {q.status} · {q.id.slice(0, 8)}
            </h2>
            {new Date(q.created).toLocaleString()}
            {q.medicineCount > 0 && (
              <p>
                {q.medicineCount}{" "}
                {q.medicineCount === 1 ? "medicine" : "medicines"} · Version{" "}
                {q.revision}
              </p>
            )}
            {cases[q.id]?.owned && <Handoff id={q.id} />}
            {!patient && (
              <details>
                <summary>Review prescription</summary>
                {q.url ? (
                  <img src={q.url} alt="Original prescription" />
                ) : (
                  <p>Image unavailable. Refresh before reviewing.</p>
                )}
                <PrescriptionEditor
                  key={q.id + ":" + q.revision}
                  q={q}
                  state={state}
                  run={run}
                />
                {q.status === "pending" && (
                  <button
                    className="light"
                    onClick={() => run("reject", { id: q.id })}
                  >
                    Reject unclear prescription
                  </button>
                )}
              </details>
            )}
          </section>
        ))}
    </>
  );
}

function PrescriptionEditor({
  q,
  state,
  run,
}: {
  q: Row;
  state: Row;
  run: Props["run"];
}) {
  const multi = Number.isInteger(q.revision);
  const [keys, setKeys] = useState(() =>
    Array.from({ length: Math.max(1, q.medicineCount || 1) }, (_, i) => i),
  );
  const next = useRef(keys.length);
  const root = useRef<HTMLDivElement>(null);
  const [error, warn] = useState("");
  const [busy, setBusy] = useState(false);
  const [summary, describe] = useState<string[]>([]);
  function forms() {
    return Array.from(
      root.current!.querySelectorAll<HTMLFormElement>("form.medicineEntry"),
    );
  }
  function summarize() {
    if (!root.current) return;
    warn("");
    describe(
      forms().map((form) => {
        const data = new FormData(form);
        const g = state.library.find((m: Row) => m.id === data.get("medicine"));
        const checked = form.querySelector<HTMLInputElement>(
          'input[type="checkbox"]',
        )?.checked;
        return (
          (checked ? "✓ " : "") +
          (g
            ? [g.generic_name, g.strength, data.get("dose"), data.get("time")]
                .filter(Boolean)
                .join(" · ")
            : "Choose a package")
        );
      }),
    );
  }
  useEffect(() => {
    summarize();
  }, [keys]);
  const presets = useRef(new Map<number, string>());
  function apply(id: string) {
    const rows = forms();
    if (busy || !state.library.some((m: Row) => m.id === id && verified(m)))
      return "Package unavailable.";
    if (rows.some((f) => new FormData(f).get("medicine") === id))
      return "Already in this draft.";
    const first = rows[0];
    if (
      rows.length === 1 &&
      first &&
      Array.from(first.elements).every(
        (el) =>
          !(
            el instanceof HTMLInputElement || el instanceof HTMLSelectElement
          ) ||
          (el instanceof HTMLInputElement && el.type === "checkbox"
            ? !el.checked
            : !el.value || el.name === "language"),
      )
    ) {
      const select = first.querySelector<HTMLSelectElement>(
        "select[name=medicine]",
      )!;
      select.value = id;
      select.dispatchEvent(new Event("input", { bubbles: true }));
      select.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      if (!multi || keys.length >= 15)
        return "No free medicine slots. Review the existing entries.";
      const key = next.current++;
      presets.current.set(key, id);
      setKeys([...keys, key]);
    }
    return "Added. Verify the original and complete the instructions below.";
  }
  async function publish() {
    if (busy) return;
    const rows = forms();
    const items = [];
    const seen = new Set();
    for (const [i, form] of rows.entries()) {
      if (!form.reportValidity()) {
        warn("Complete and verify medicine " + (i + 1) + " before publishing.");
        return;
      }
      const fields = Object.fromEntries(new FormData(form));
      if (seen.has(fields.medicine)) {
        warn(
          "Medicine " +
            (i + 1) +
            " repeats a package. Check the original. Multiple daily doses of one package require clarification.",
        );
        form
          .querySelector("select[name=medicine]")
          ?.scrollIntoView({ block: "center" });
        return;
      }
      seen.add(fields.medicine);
      items.push({ ...fields, confirmed: true });
    }
    if (
      items.length !== keys.length ||
      !confirm(
        "Publish " +
          items.length +
          " reviewed " +
          (items.length === 1 ? "medicine" : "medicines") +
          " together?" +
          (q.status === "approved"
            ? " This replaces all " +
              (q.medicineCount || 1) +
              " previous entries on this prescription."
            : ""),
      )
    )
      return;
    setBusy(true);
    try {
      await run(
        multi ? "publish" : "approve",
        multi
          ? { id: q.id, revision: q.revision, items }
          : { id: q.id, ...items[0] },
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      ref={root}
      className="multiReview"
      onInput={() => queueMicrotask(summarize)}
    >
      {q.status === "approved" && (
        <p role="note">
          Recheck the original before revising. Publishing replaces the complete
          prescription, including any entries you remove.
        </p>
      )}
      {q.status === "pending" && q.url && (
        <ScanReview url={q.url} library={state.library} apply={apply} />
      )}
      {keys.map((key, index) => (
        <form
          className="medicineEntry"
          key={key}
          onSubmit={(e) => e.preventDefault()}
        >
          <div className="entryTitle">
            <h2>
              Medicine {index + 1} of {keys.length}
            </h2>
            {keys.length > 1 && (
              <button
                type="button"
                className="light"
                disabled={busy}
                aria-label={"Remove medicine " + (index + 1)}
                onClick={() => {
                  if (confirm("Remove this medicine from the draft?"))
                    setKeys(keys.filter((k) => k !== key));
                }}
              >
                Remove
              </button>
            )}
          </div>
          <small>Once daily · Verify each medicine separately</small>
          {!state.library.some(verified) && (
            <p role="alert">
              No verified packages yet. Open Library to check package photos
              before reviewing a prescription.
            </p>
          )}
          <select
            defaultValue={presets.current.get(key) || ""}
            aria-label="Verified medicine"
            name="medicine"
            required
          >
            <option value="">Choose verified package</option>
            {state.library.filter(verified).map((g: Row) => (
              <option value={g.id} key={g.id}>
                {g.generic_name} {g.brand_name} {g.strength} {g.dosage_form}{" "}
                {g.manufacturer}
              </option>
            ))}
          </select>
          <Fields names="dose route" />
          <select aria-label="Food" name="food" required>
            <option value="">Food instructions</option>
            {["before", "with", "after", "empty", "unspecified"].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          <label>
            Time (IST)
            <input type="time" name="time" required />
          </label>
          <label>
            Start
            <input name="start" type="date" required />
          </label>
          <label>
            Days
            <input type="number" min="1" max="365" name="days" required />
          </label>
          <select name="language" aria-label="Reviewed language">
            {Object.entries(languages).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <PlanCheck library={state.library} />
          <Narration library={state.library} />
          <label>
            <input type="checkbox" required />I matched the medicine, strength,
            form, package, dose, route, food, schedule and duration to the
            original. No exceptions are missing. I checked any manual wording
            {config.demo ? "" : " and the approved narration"}.
          </label>
          <Preview library={state.library} />
        </form>
      ))}
      <div className="publishGroup">
        {multi && keys.length < 15 && (
          <button
            type="button"
            className="light"
            disabled={busy}
            onClick={() => {
              const id = next.current++;
              setKeys([...keys, id]);
              requestAnimationFrame(() =>
                forms()
                  .at(-1)
                  ?.querySelector<HTMLSelectElement>('select[name="medicine"]')
                  ?.focus(),
              );
            }}
          >
            + Add medicine
          </button>
        )}
        {keys.length > 1 && (
          <>
            <h3>Review all {keys.length} medicines</h3>
            <ol>
              {summary.map((v, i) => (
                <li key={i}>{v}</li>
              ))}
            </ol>
            <p>
              Check for missing medicines and duplicate ingredients before
              publishing.
            </p>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button type="button" disabled={busy} onClick={publish}>
          {busy
            ? "Publishing…"
            : keys.length === 1
              ? "Approve and publish"
              : "Approve and publish all " + keys.length}
        </button>
      </div>
    </div>
  );
}

function Upload({
  patient,
  library,
  run,
}: {
  patient: boolean;
  library: boolean;
  run: Props["run"];
}) {
  const [busy, wait] = useState(false);
  const [uploadError, showError] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        if (!String(data.get("barcode") ?? "").trim()) data.delete("barcode");
        showError("");
        wait(true);
        try {
          await run(patient ? "upload" : "add", {
            ...Object.fromEntries(data),
            image: await read(data.get("image") as File),
            confirmed: true,
          });
          form.reset();
        } catch (err) {
          showError(String(err));
          /* Preserve the selected file and form for retry. */
        } finally {
          wait(false);
        }
      }}
    >
      <h2>{patient ? "Send for pharmacist review" : "Register a package"}</h2>
      {library && (
        <Fields names="name brand strength form manufacturer barcode source licence credit" />
      )}
      <ImageInput />
      {uploadError && <p role="alert">{uploadError}</p>}
      <small>
        JPEG, PNG or WebP · up to 5 MB. On mobile, choose camera or gallery.
      </small>
      <label>
        <input type="checkbox" required />
        {patient
          ? "I agree to share this image with verified pharmacists for review."
          : "I checked the source and have permission to use this photo."}
      </label>
      <button disabled={busy}>
        {busy
          ? "Processing…"
          : patient
            ? "Upload prescription"
            : "Add to library"}
      </button>
    </form>
  );
}
