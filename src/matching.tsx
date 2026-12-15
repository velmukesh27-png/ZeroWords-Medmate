import { useEffect, useState, useRef } from "react";
import { ScanSearch, CheckCircle2, ShieldQuestion } from "lucide-react";
import { type Row, day, languages } from "./api";
import "./matching.css";
import { sampleVoice, speak, stop } from "./speech";

type Result = {
  case: string;
  prescription: string;
  model: string;
  expected: string;
  decision: string;
};
type Report = { model: string; timestamp: string; results: Result[] };
export function MatchReport() {
  const [report, set] = useState<Report>();
  const [failed, fail] = useState(false);
  const [filter, choose] = useState("all");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/fictional-matches.json", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((r) => {
        if (!Array.isArray(r.results)) throw Error();
        set(r);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, []);
  if (!report)
    return (
      <section role="status">
        {failed ? "Gemma evaluation unavailable." : "Loading Gemma evaluation…"}
      </section>
    );
  const rows = report.results;
  const matched = rows.filter((r) => r.decision !== "REVIEW").length;
  return (
    <section className="matchReport">
      <div className="row">
        <ScanSearch />
        <h2>Medicine matching</h2>
        <small>Fictional cases</small>
      </div>
      <p>
        Adaption · {report.model} · Recorded{" "}
        {new Date(report.timestamp).toLocaleString()}
      </p>
      <div className="matchStats">
        <div>
          <b>
            {rows.filter((r) => r.model === r.expected).length}/{rows.length}
          </b>
          Expected answers
        </div>
        <div>
          <b>{matched}</b>Suggestions
        </div>
        <div>
          <b>{rows.length - matched}</b>Manual checks
        </div>
      </div>
      <label>
        Show{" "}
        <select value={filter} onChange={(e) => choose(e.target.value)}>
          <option value="all">All cases</option>
          <option value="suggest">Suggestions</option>
          <option value="review">Manual checks</option>
        </select>
      </label>
      {rows
        .filter(
          (r) =>
            filter === "all" ||
            (r.decision === "REVIEW" ? "review" : "suggest") === filter,
        )
        .map((r) => (
          <div className="matchRow" key={r.case}>
            <div>
              <b>{r.prescription}</b>
              <small>
                Gemma · {r.model === "REVIEW" ? "Review" : "Sample " + r.model}
              </small>
            </div>
            {r.decision === "REVIEW" ? (
              <span>
                <ShieldQuestion />
                Review
              </span>
            ) : (
              <strong>
                <CheckCircle2 />
                Sample {r.decision}
              </strong>
            )}
          </div>
        ))}
      <p>
        These results measure name matching on a small training catalog. Every
        plan still needs pharmacist approval.
      </p>
    </section>
  );
}
export function TrainingSuggestion({
  record,
  library,
}: {
  record: Row;
  library: Row[];
}) {
  const proposal = record.data?.trainingMatch;
  if (!proposal) return null;
  const candidates = library.filter(
    (g) =>
      g.generic_name === proposal &&
      g.checked &&
      g.verification_status &&
      g.brand_name === "Training only" &&
      g.dosage_form === "Demo" &&
      g.strength === "—",
  );
  const target =
    proposal === "Sample A" && candidates.length === 1 ? candidates[0] : null;
  return (
    <div className="trainingSuggestion">
      <small>Gemma 4 31B · Recorded fictional example</small>
      {target ? (
        <>
          <h3>Suggested package · {target.generic_name}</h3>
          <p>
            Compare the original image and verified package before applying.
            Instructions stay blank for review.
          </p>
          <button
            type="button"
            onClick={(e) => {
              const field =
                e.currentTarget.form?.elements.namedItem("medicine");
              if (field instanceof HTMLSelectElement) {
                field.value = target.id;
                field.dispatchEvent(new Event("input", { bubbles: true }));
                field.focus();
              }
            }}
          >
            Use Sample A suggestion
          </button>
          <ExamplePlayer medicine={target.id} />
        </>
      ) : (
        <p>Manual review needed. No unique verified match was established.</p>
      )}
    </div>
  );
}

function ExamplePlayer({ medicine }: { medicine: string }) {
  const loadButton = useRef<HTMLButtonElement>(null);
  const [confirming, ask] = useState(false);
  const [language, select] = useState("");
  const [status, show] = useState("");
  const [playing, setPlaying] = useState(false);
  function silence() {
    stop();
    setPlaying(false);
    show("");
  }
  useEffect(() => {
    const form = loadButton.current!.form!;
    function clear(event: Event) {
      const input = event.target;
      if (
        !(input instanceof HTMLElement) ||
        input.closest(".voiceOptions, .samplePlayer") ||
        input.matches("[type=checkbox]")
      )
        return;
      ask(false);
      silence();
      select("");
    }
    form.addEventListener("input", clear);
    form.addEventListener("submit", silence);
    form.addEventListener("preview", silence);
    const details = form.closest("details");
    function close() {
      if (!details?.open) silence();
    }
    details?.addEventListener("toggle", close);
    return () => {
      form.removeEventListener("input", clear);
      form.removeEventListener("submit", silence);
      form.removeEventListener("preview", silence);
      details?.removeEventListener("toggle", close);
      stop();
    };
  }, []);
  function play(form: HTMLFormElement) {
    const data = new FormData(form);
    const lang = String(data.get("language"));
    const script = String(data.get("script"));
    if (!sampleVoice(lang, script)) {
      select("");
      show("Recording unavailable. Check the schedule and narration below.");
      return;
    }
    select(lang);
    setPlaying(true);
    show("Preparing audio…");
    void speak(
      { language: lang, additional_instruction: script, playExample: true },
      1,
      () => {
        setPlaying(false);
        show("Playback failed. Check browser audio permissions and try again.");
      },
      (source) => show(source + " · " + languages[lang]),
      () => {
        setPlaying(false);
        show("Playback complete");
      },
    );
  }
  function load(replace = false) {
    const form = loadButton.current!.form!;
    const fields: Record<string, string> = {
      medicine,
      dose: "1 token",
      route: "Simulation",
      food: "unspecified",
      days: "2",
      time: "10:00",
      start: day(),
    };
    const prior = new FormData(form);
    const edited =
      form.querySelector("textarea[data-manual=true]") && prior.get("script");
    if (
      !replace &&
      (edited ||
        Object.keys(fields).some(
          (k) => prior.get(k) && prior.get(k) !== fields[k],
        ))
    ) {
      ask(true);
      return;
    }
    ask(false);
    form.dataset.sampleId = medicine;
    form.dataset.sampleStart = fields.start;
    for (const [name, value] of Object.entries(fields)) {
      (form.elements.namedItem(name) as HTMLInputElement).value = value;
    }
    form.dispatchEvent(new Event("load-sample"));
    play(form);
  }
  return (
    <>
      <button
        ref={loadButton}
        type="button"
        className="light"
        onClick={() => load()}
      >
        Load ElevenLabs example
      </button>
      {confirming ? (
        <div className="samplePrompt">
          <p>
            Replace your schedule and narration with the fictional Sample A
            example? Your draft will be lost.
          </p>
          <button type="button" onClick={() => load(true)}>
            Replace with example
          </button>
          <button type="button" className="light" onClick={() => ask(false)}>
            Keep my draft
          </button>
        </div>
      ) : language ? (
        <div className="samplePlayer">
          <strong>Sample A loaded · 10:00 IST · 2 days</strong>
          <label>
            Example language
            <select
              value={language}
              onChange={(e) => {
                const form = e.currentTarget.form!;
                const field = form.elements.namedItem(
                  "language",
                ) as HTMLSelectElement;
                field.value = e.target.value;
                field.dispatchEvent(new Event("input", { bubbles: true }));
                play(form);
              }}
            >
              {Object.entries(languages).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() =>
              playing ? silence() : play(loadButton.current!.form!)
            }
          >
            {playing ? "Stop example" : "Replay example"}
          </button>
          <p>Review the schedule and narration below before approval.</p>
        </div>
      ) : (
        <p>
          Load the fictional schedule and play the recording in the selected
          language.
        </p>
      )}
      <div role="status">{status}</div>
    </>
  );
}
