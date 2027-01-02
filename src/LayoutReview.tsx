import { chennai } from "./chennai-data";
import { reviewNumber } from "./number-review";
import type { Row } from "./api";
import { detectBill } from "./bills";
import { BillDraft } from "./BillDraft";
import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { buildNames, detect, type Region } from "./medicine-lines";
import type { Worker } from "tesseract.js";
import { TriangleAlert, ScanText } from "lucide-react";
import "./scan.css";
type Result = ReturnType<typeof detect>[number] & { supply?: boolean };
async function vocabulary() {
  const [india, existing] = await Promise.all([
    api("scanNames"),
    fetch("/india-brands.json").then((r) => r.json()),
  ]);
  return {
    makers: (india.makers || []) as string[],
    names: new Set<string>([
      ...india.names,
      ...buildNames(existing.brands.map((r: { brand: string }) => r.brand)),
    ]),
  };
}
function LineCrop({ line, image }: { line: Region; image: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const { x0, y0, x1, y1 } = line.bbox;
    const canvas = ref.current!;
    const x = Math.max(0, x0 - 10),
      y = Math.max(0, y0 - 7);
    canvas.width = Math.min(image.width, x1 + 10) - x;
    canvas.height = Math.min(image.height, y1 + 7) - y;
    canvas.getContext("2d")!.drawImage(image, -x, -y);
  }, [image, line]);
  return (
    <canvas
      ref={ref}
      style={{ maxWidth: "100%", maxHeight: 140 }}
      aria-label="Original line"
    />
  );
}
export function LayoutReview({
  url,
  bill = false,
  packages = [],
}: {
  url?: string;
  bill?: boolean;
  packages?: Row[];
}) {
  const [file, select] = useState<File>(),
    [message, say] = useState(""),
    [busy, setBusy] = useState(false);
  const [page, show] = useState<HTMLCanvasElement>(),
    [lines, set] = useState<Result[]>([]),
    [visible, more] = useState(12);
  const current = useRef(0),
    worker = useRef<Worker | null>(null);
  function stop() {
    current.current++;
    const old = worker.current;
    worker.current = null;
    if (old) void old.terminate();
  }
  useEffect(() => () => stop(), []);
  function reset() {
    stop();

    show(undefined);
    set([]);
    say("");
    more(12);
    setBusy(false);
  }
  async function scan() {
    reset();
    const generation = current.current;
    setBusy(true);
    say("Preparing the on-device scan…");
    const timer = setTimeout(() => {
      if (generation === current.current) {
        reset();
        say("Scan timed out. Try a smaller image.");
      }
    }, 120000);
    let notice = "Choose a PNG, JPEG or WebP file under 5 MB.";
    try {
      let input: Blob | undefined = file;
      if (url) {
        const res = await fetch(url, {
          cache: "no-store",
          credentials: "omit",
        });
        if (!res.ok) throw Error();
        input = await res.blob();
      }
      if (
        !input ||
        (input.type !== "" &&
          input.type !== "application/octet-stream" &&
          !["image/jpeg", "image/png", "image/webp"].includes(input.type)) ||
        input.size > 5 * 1024 * 1024
      )
        throw Error();
      notice =
        "The browser could not read the image. Save it locally and choose it again.";
      const bitmap = await createImageBitmap(input);
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 3000 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(scale * bitmap.width);
      canvas.height = Math.round(scale * bitmap.height);
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      notice =
        "Cannot load OCR or staff catalogue. Refresh and check your connection.";
      const [{ createWorker, OEM, PSM }, { names, makers }] = await Promise.all(
        [import("tesseract.js"), vocabulary()],
      );
      if (generation !== current.current) return;
      const base = location.origin + "/scan";
      notice =
        "OCR engine unavailable. Reload to re-download the language files.";
      const reader = await createWorker("eng", OEM.LSTM_ONLY, {
        workerPath: base + "/worker.min.js",
        corePath: base,
        langPath: base,
        workerBlobURL: false,
        cacheMethod: "none",
        errorHandler: () => {},
      });
      if (generation !== current.current) {
        await reader.terminate();
        return;
      }
      worker.current = reader;
      notice = "OCR could not read this image. Try a smaller crop.";
      const rows: Region[] = [];
      for (const pass of bill
        ? [PSM.SINGLE_BLOCK]
        : [PSM.SINGLE_BLOCK, PSM.SPARSE_TEXT]) {
        say(
          bill
            ? "Reading printed bill…"
            : pass === PSM.SINGLE_BLOCK
              ? "1 of 2 · Reading continuous lines…"
              : "2 of 2 · Finding separate text regions…",
        );
        await reader.setParameters({ tessedit_pageseg_mode: pass });
        const { data } = await reader.recognize(
          canvas,
          {},
          { blocks: true, text: true },
        );
        if (generation !== current.current) return;
        for (const block of data.blocks || [])
          for (const p of block.paragraphs)
            for (const l of p.lines)
              rows.push({
                text: l.text.trim(),
                confidence: l.confidence,
                bbox: l.bbox,
                words: bill
                  ? l.words.map((w) => [w.text, w.bbox.x0, w.bbox.x1])
                  : undefined,
                pass,
              });
      }
      notice = "Could not match the scanned lines. Please retry.";
      const result = bill
        ? detectBill(rows, names, [
            ...makers,
            ...chennai.flatMap((g) => (g.product?.[4] ? [g.product[4]] : [])),
            ...packages.map((m) => m.manufacturer).filter(Boolean),
          ])
        : detect(rows, names);
      if (bill) {
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
        for (const l of result)
          if (l.candidate && !("makerNote" in l))
            l.numberHint = reviewNumber(l, pixels);
      }
      show(canvas);
      set(result);
      say(
        result.filter((r) => r.candidate).length +
          " possible medicine lines. " +
          (bill
            ? result.filter((r) => "supply" in r && r.supply).length +
              " supplies. "
            : "") +
          "Review the full image for missed or repeated text.",
      );
    } catch {
      if (generation === current.current) say(notice);
    } finally {
      clearTimeout(timer);
      if (generation === current.current) {
        stop();
        setBusy(false);
      }
    }
  }
  const possible = lines.filter((l) => l.candidate || l.supply),
    others = lines.filter((l) => !l.candidate && !l.supply);
  const row = (l: Result, i: number) => (
    <article key={i} className="scanLine">
      <strong>
        <TriangleAlert size={18} />
        {l.reason} · unverified
      </strong>
      {page && <LineCrop line={l} image={page} />}
      <span>{l.text}</span>
      {l.candidate && l.matches.length > 0 && (
        <small>
          Indian reference words · {l.matches.join(", ")}. Check the entire
          product name and strength.
        </small>
      )}
    </article>
  );
  return (
    <section className="scanReview">
      <h3>
        <ScanText />
        {bill ? "Printed pharmacy bill" : "Medicine-line test"}
      </h3>
      <p>
        {bill
          ? "Experimental · English print only. Compare each result with the original. A billed quantity is not a dose. Catalogue search sends the displayed product details including manufacturer to MedMate. No plan is created."
          : "Experimental · May miss handwriting and misread numbers. No automatic selections or changes to plans."}
      </p>
      {!url && (
        <label>
          Choose a fictional {bill ? "bill" : "prescription"} · PNG, JPEG or
          WebP up to 5 MB. The image and full text stay on this device.
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              reset();
              select(e.target.files?.[0]);
            }}
          />
        </label>
      )}
      <div className="row">
        {busy ? (
          <button type="button" onClick={reset}>
            Cancel
          </button>
        ) : (
          <button type="button" disabled={!url && !file} onClick={scan}>
            {bill ? "Fill bill list" : "Detect medicine lines"}
          </button>
        )}
        {page && (
          <button type="button" className="light" onClick={reset}>
            Clear results
          </button>
        )}
      </div>
      <p role="status">{message}</p>
      {page && (
        <>
          <details open>
            <summary>Page layout · orange boxes mark possible lines</summary>
            <canvas
              aria-label="Full page with line outlines"
              style={{ width: "100%" }}
              ref={(el) => {
                if (!el) return;
                el.width = page.width;
                el.height = page.height;
                const ctx = el.getContext("2d")!;
                ctx.drawImage(page, 0, 0);
                ctx.strokeStyle = "#d45309";
                ctx.lineWidth = Math.max(2, page.width / 350);
                for (const { bbox: b } of possible)
                  ctx.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
              }}
            />
          </details>
          {bill ? (
            <BillDraft
              packages={packages}
              lines={possible.map((l) => ({ ...l, supply: !!l.supply }))}
              crop={(l) => <LineCrop line={l} image={page} />}
            />
          ) : (
            possible.map(row)
          )}
          <details>
            <summary>Warnings and other text ({others.length})</summary>
            {others.slice(0, visible).map(row)}
            {visible < others.length && (
              <button type="button" onClick={() => more(visible + 12)}>
                More lines
              </button>
            )}
          </details>
        </>
      )}
    </section>
  );
}
