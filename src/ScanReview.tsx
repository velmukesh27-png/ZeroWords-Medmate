import { LayoutReview } from "./LayoutReview";
import { useState, useRef, useEffect } from "react";
import type { Row } from "./api";
import { Handwriting } from "./Handwriting";
import { splitScan, assess, linesFromPage, type ScanLine } from "./scan";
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
  const [scanned, mark] = useState(false);
  const [extra, extras] = useState<string[]>([]),
    [unclear, hold] = useState<ScanLine[]>([]);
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
      const { medicines, uncertain, other } = splitScan(rows, library);
      mark(rows.length > 0);
      set((prev) => [...prev, ...medicines]);
      extras(other);
      hold((prev) => [...prev, ...uncertain]);
      say(
        rows.length
          ? medicines.length +
              " medicine candidates. Compare with the original for omissions."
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
        On-device recognition · Check the original before use. Scans can miss
        lines and misread numbers.
      </p>
      {!scanned && !busy && (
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
      <details>
        <summary>Experimental layout detection</summary>
        <LayoutReview key={url} url={url} />
      </details>
      <Handwriting
        url={url}
        add={(text) => {
          const row = { text, confidence: null, handwritten: true };
          if (splitScan([row], library).medicines.length) {
            set((prev) => [...prev, row]);
          } else hold((prev) => [...prev, row]);
        }}
      />
      {!!unclear.length && (
        <div className="scanLine">
          <strong>
            <TriangleAlert /> Check separately · {unclear.length}
          </strong>
          {unclear.map((line, i) => (
            <div key={i}>{line.text}</div>
          ))}
        </div>
      )}
      {!!extra.length && (
        <details>
          <summary>
            Other scanned text ({extra.length}) · Check for missed medicines
          </summary>
          {extra.map((s, i) => (
            <p key={i}>{s}</p>
          ))}
        </details>
      )}
      {!!lines.length && (
        <small>
          Temporary medicine checklist · Compare with the original. Only a
          pharmacist can choose a verified package. No dose or schedule is
          copied.
        </small>
      )}
      {lines.map((line, i) => {
        const { warnings, candidates, eligible } = assess(line, library);
        return (
          <div className="scanLine" key={i}>
            <label>
              Candidate {i + 1}
              <input
                value={line.text}
                onChange={(e) =>
                  set(
                    lines.map((l, j) =>
                      i === j
                        ? { ...l, text: e.target.value, confidence: null }
                        : l,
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
