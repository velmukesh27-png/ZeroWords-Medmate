import { useState, useRef, useEffect } from "react";
import type { Row } from "./api";
import { assess, linesFromPage, type ScanLine } from "./scan";
import type { Worker } from "tesseract.js";
import { ScanText, TriangleAlert } from "lucide-react";
import "./scan.css";
export function ScanReview({
  url,
  library,
  apply,
}: {
  url: string;
  library: Row[];
  apply: (id: string) => string;
}) {
  const [lines, set] = useState<ScanLine[]>([]),
    [status, say] = useState(""),
    [busy, wait] = useState(false);
  const generation = useRef(0),
    worker = useRef<Worker | null>(null);
  function cancel() {
    generation.current++;
    const current = worker.current;
    worker.current = null;
    if (current) void current.terminate();
  }
  useEffect(() => () => cancel(), []);
  async function scan() {
    const token = ++generation.current;
    wait(true);
    say("Loading the on-device reader…");
    const base = location.origin + "/scan";
    const timer = setTimeout(() => {
      if (token === generation.current) {
        cancel();
        wait(false);
        say("Scan timed out. Enter the lines manually.");
      }
    }, 90000);
    try {
      const response = await fetch(url, {
        cache: "no-store",
        credentials: "omit",
      });
      if (!response.ok) throw Error();
      const image = await response.blob();
      if (image.size > 5 * 1024 * 1024) throw Error();
      const { createWorker, OEM, PSM } = await import("tesseract.js");
      if (token !== generation.current) return;
      const reader = await createWorker("eng", OEM.LSTM_ONLY, {
        workerPath: base + "/worker.min.js",
        workerBlobURL: false,
        corePath: base,
        langPath: base,
        cacheMethod: "none",
        errorHandler: () => {},
      });
      if (token !== generation.current) {
        await reader.terminate();
        return;
      }
      worker.current = reader;
      say("Reading printed lines…");
      await reader.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
      const { data } = await reader.recognize(
        image,
        {},
        { blocks: true, text: true },
      );
      if (token !== generation.current) return;
      const rows = linesFromPage(data);
      set(rows);
      say(
        rows.length
          ? rows.length + " lines found. Compare every line with the original."
          : "No readable lines. Enter them manually.",
      );
    } catch {
      if (token === generation.current)
        say(
          "Could not read the image. Refresh the prescription or enter lines manually.",
        );
    } finally {
      clearTimeout(timer);
      if (token === generation.current) {
        cancel();
        wait(false);
      }
    }
  }
  return (
    <div className="scanReview">
      <h3>
        <ScanText aria-hidden /> Prescription scan
      </h3>
      <p>
        Printed English only · Runs on this device. Read handwriting manually.
        Scans can miss lines and misread numbers.
      </p>
      {!lines.length && !busy && (
        <button type="button" onClick={scan}>
          Scan printed prescription
        </button>
      )}
      {busy && (
        <button
          type="button"
          onClick={() => {
            cancel();
            wait(false);
            say("Scan cancelled.");
          }}
        >
          Cancel scan
        </button>
      )}
      <p role="status">{status}</p>
      {!!lines.length && (
        <small>
          Temporary checklist · Remove headings and unrelated text. Only a
          pharmacist can choose a verified package. No dose or schedule is
          copied.
        </small>
      )}
      {lines.map((line, i) => {
        const { warnings, candidates, eligible } = assess(line, library);
        return (
          <div className="scanLine" key={i}>
            <label>
              Line {i + 1}
              <input
                value={line.text}
                onChange={(e) =>
                  set(
                    lines.map((l, j) =>
                      i === j ? { text: e.target.value, confidence: null } : l,
                    ),
                  )
                }
              />
            </label>
            {warnings.length > 0 && (
              <strong>
                <TriangleAlert aria-hidden /> {warnings.join(" · ")}
              </strong>
            )}
            {candidates.slice(0, 4).map((m) => (
              <div key={m.id}>
                {[
                  m.brand_name,
                  m.generic_name,
                  m.strength,
                  m.dosage_form,
                  m.manufacturer,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            ))}
            {eligible && (
              <button type="button" onClick={() => say(apply(eligible.id))}>
                Add verified package to draft
              </button>
            )}
            <button
              className="light"
              type="button"
              aria-label={"Remove line " + (i + 1)}
              onClick={() => set(lines.filter((_, j) => i !== j))}
            >
              Remove line
            </button>
          </div>
        );
      })}
      {!busy && (
        <button
          className="light"
          type="button"
          onClick={() => set([...lines, { text: "", confidence: null }])}
        >
          + Enter line manually
        </button>
      )}
    </div>
  );
}
