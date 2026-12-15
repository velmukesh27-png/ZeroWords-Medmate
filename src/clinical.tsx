import { useState, useRef, useEffect } from "react";
import {
  Users,
  ClipboardCheck,
  Inbox,
  Volume2,
  X,
  QrCode,
  Sunrise,
  Sun,
  Sunset,
  Moon,
  Pill,
  Utensils,
  ArrowRight,
} from "lucide-react";
import { api, config, languages, type Row } from "./api";
import { workshopRecording } from "./demo-review";
import seedSpeech from "./seed-speech.json";
import { speak, stop, sampleVoice } from "./speech";
import { VoiceOptions } from "./voice-options";
import { Bottle } from "./visual";
import QR from "qrcode";
export function Summary({ items }: { items: [string, number][] }) {
  return (
    <div className="metrics">
      {items.map(([title, value], i) => {
        const Icon = [Users, Inbox, ClipboardCheck][i % 3];
        return (
          <div key={title}>
            <Icon />
            <span>{title}</span>
            <b>{value}</b>
          </div>
        );
      })}
    </div>
  );
}
export function Handoff({ id }: { id: string }) {
  const [value, set] = useState(""),
    [error, say] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        className="light"
        onClick={async () => {
          try {
            const { token } = await api("handoff", { id });
            set(
              await QR.toDataURL(location.origin + "/handoff#" + token, {
                width: 280,
              }),
            );
            dialog.current?.showModal();
          } catch {
            say("Unable to generate a code. Refresh the queue.");
          }
        }}
      >
        <QrCode />
        Patient QR
      </button>
      {error}
      <dialog ref={dialog} aria-label="Patient QR">
        <h2>Open the approved plan</h2>
        <p>
          Only the original patient can redeem this link. Single use within ten
          minutes.
        </p>
        {value && <img src={value} alt="One-time plan link" />}
        <button onClick={() => dialog.current?.close()}>Close</button>
      </dialog>
    </>
  );
}
export function Preview({ library }: { library: Row[] }) {
  const [draft, set] = useState<Row>({}),
    [error, say] = useState("");
  const clip = draft.fixtureClip || sampleVoice(draft.language, draft.script);
  const request = useRef(0);
  const [recording, updateRecording] = useState<{
    pending?: boolean;
    url?: string;
    remaining?: number;
    failure?: string;
  }>({});
  const recorded = !!(clip || recording.url);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => () => stop(), []);
  const g = library.find((v) => v.id === draft.medicine),
    h = parseInt(draft.time),
    Icon = h < 5 || h >= 20 ? Moon : h < 12 ? Sunrise : h < 17 ? Sun : Sunset;
  return (
    <>
      <button
        className="light"
        type="button"
        onClick={(e) => {
          const form = e.currentTarget.form!;
          form.dispatchEvent(new Event("preview"));
          for (const field of Array.from(form.elements)) {
            if (
              ((field instanceof HTMLInputElement &&
                field.type !== "checkbox") ||
                field instanceof HTMLSelectElement ||
                field instanceof HTMLTextAreaElement) &&
              !field.reportValidity()
            )
              return;
          }
          say("");
          const values = Object.fromEntries(new FormData(form)) as Record<
            string,
            string
          >;
          const idx = Number(form.dataset.exampleIndex);
          if (
            config.demo &&
            Number.isInteger(idx) &&
            form.dataset.exampleId === values.medicine &&
            values.script ===
              seedSpeech[values.language as keyof typeof seedSpeech]?.[idx] &&
            values.time === ["08:00", "13:30", "20:00"][idx] &&
            values.dose === "1 token" &&
            values.route === "Simulation" &&
            values.food === ["after", "with", "before"][idx] &&
            values.days === "7" &&
            values.start === form.dataset.exampleStart
          )
            values.fixtureClip =
              "/journey/" + values.language + "-seed" + idx + ".wav";
          const demoAudio = config.demo
            ? workshopRecording(
                library.find((g) => g.id === values.medicine),
                values,
              )
            : undefined;
          if (demoAudio && demoAudio.script === values.script)
            values.fixtureClip = demoAudio.clip;
          set(values);
          const version = ++request.current;
          updateRecording({});
          if (
            config.customVoice &&
            !values.fixtureClip &&
            !sampleVoice(values.language, values.script)
          ) {
            updateRecording({ pending: true });
            void api("customVoice", values)
              .then((data) => {
                if (request.current === version) updateRecording(data);
              })
              .catch((err) => {
                if (request.current === version)
                  updateRecording({ failure: err.message });
              });
          }
          dialog.current?.showModal();
        }}
      >
        Preview pictures and audio
      </button>
      <dialog
        ref={dialog}
        aria-label="Preview draft"
        onClose={() => {
          request.current++;
          stop();
          updateRecording({});
        }}
      >
        <h2>
          Draft · {g?.generic_name} {g?.strength}
        </h2>
        <p>
          {draft.start} · {draft.days} days · {draft.route}
        </p>
        {g?.url ? (
          <img src={g.url} alt={g.brand_name} width="158" />
        ) : (
          config.demo && <Bottle name={g?.generic_name} />
        )}
        <div className="row">
          <Icon /> {draft.time} IST · {draft.dose}
        </div>
        <div className="row">
          {draft.food === "after" ? (
            <>
              <Utensils />
              <ArrowRight />
              <Pill />
            </>
          ) : draft.food === "before" ? (
            <>
              <Pill />
              <ArrowRight />
              <Utensils />
            </>
          ) : null}
          {draft.food}
        </div>
        <p lang={draft.language}>{draft.script}</p>
        {recording.pending && (
          <p role="status">Preparing ElevenLabs narration…</p>
        )}
        {recording.failure && <p role="alert">{recording.failure}</p>}
        {recording.remaining !== undefined && (
          <p>{recording.remaining} new recordings left · Replay is free</p>
        )}
        {!recorded &&
          !recording.pending &&
          !recording.failure &&
          !config.speech && (
            <p>
              Local speech only. No ElevenLabs recording matches this draft.
              {config.customVoice
                ? " Use a verified sample, supported dose and route, and the automatic draft."
                : config.demo &&
                  " For the fictional Sample A recording, close this preview and choose Load ElevenLabs example on the matching case."}
            </p>
          )}
        {draft.language && !recording.pending && !recording.failure && (
          <VoiceOptions
            recorded={recorded}
            key={draft.language}
            language={draft.language}
            reset={() => say("")}
          />
        )}
        <div className="row">
          <button
            type="button"
            disabled={recording.pending || !!recording.failure}
            onClick={() => {
              say("Preparing audio…");
              void speak(
                {
                  additional_instruction: draft.script,
                  preview: true,
                  previewAudio: clip || recording.url,
                  language: draft.language,
                },
                1,
                () =>
                  say(
                    clip
                      ? "ElevenLabs playback failed. Open the recording below or try again."
                      : "Audio could not play. Check your browser audio settings and retry.",
                  ),
                (source) => say(source + " · " + languages[draft.language]),
                () => say("Playback complete"),
              );
            }}
          >
            <Volume2 />
            {recording.pending
              ? "Generating…"
              : recording.failure
                ? "Recording unavailable"
                : recorded
                  ? "Play ElevenLabs recording"
                  : config.speech
                    ? "Listen"
                    : "Listen locally"}
          </button>
          <button
            className="light"
            type="button"
            onClick={() => dialog.current?.close()}
          >
            <X />
            Close
          </button>
        </div>
        <span role="status">{error}</span>
        {clip && (
          <a href={clip} target="_blank" rel="noreferrer">
            Open original MP3 · {languages[draft.language]}
          </a>
        )}
      </dialog>
    </>
  );
}
