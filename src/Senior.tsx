import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  X,
  Volume2,
  Square,
  Camera,
  TriangleAlert,
  Languages,
  HandHeart,
  ImageOff,
  Utensils,
  Sunrise,
  Sun,
  Sunset,
  Moon,
  LogOut,
} from "lucide-react";
import { day, languages, type Row, type Props } from "./api";
import { speak, stop } from "./speech";
import { ClockFace } from "./practice";
import { seniorText } from "./senior-text";
function pref(key: string, value?: string) {
  try {
    if (value !== undefined) localStorage.setItem(key, value);
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function seniorPreference(id: string, enabled?: boolean) {
  return (
    pref(
      "medmate.senior." + id,
      enabled === undefined ? undefined : String(enabled),
    ) === "true"
  );
}
export function SeniorEntry({
  state,
  enter,
}: {
  state: Row;
  enter: () => void;
}) {
  const text = seniorText(
    pref("medmate.seniorVoice." + state.uid) || state.language,
  );
  return (
    <button className="senior-entry" onClick={enter}>
      <HandHeart />
      {text.mode}
    </button>
  );
}
export function Senior({
  state,
  run,
  exit,
  reminder,
}: {
  state: Row;
  run: Props["run"];
  exit: () => void;
  reminder: boolean;
}) {
  const key = "medmate.seniorVoice." + state.uid;
  const [lang, select] = useState<string>(
    () => pref(key) || state.language || "en",
  );
  const t = seniorText(lang);
  const [selected, choose] = useState(""),
    [voice, playing] = useState(""),
    [message, say] = useState(""),
    [busy, wait] = useState(false),
    [badPhoto, broken] = useState("");
  const [pending, ask] = useState<"taken" | "missed" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const date = day();
  const plans: Row[] = Array.from(
    new Map<string, Row>(
      state.plans
        .filter(
          (q: Row) =>
            q.approval_status === "approved" &&
            q.start_date <= date &&
            q.end_date >= date,
        )
        .map((q: Row) => [q.id, q]),
    ).values(),
  ).sort(
    (a, b) =>
      a.scheduled_time.localeCompare(b.scheduled_time) ||
      a.id.localeCompare(b.id),
  );
  const index = Math.max(
      0,
      plans.findIndex((q) => q.id === selected),
    ),
    p = plans[index],
    status = p?.reports?.[date];
  const low = Object.values(state.inventory?.stock ?? {}).some(
    (s: any) => s.level === "low" || s.level === "empty",
  );
  const hour = parseInt(p?.scheduled_time),
    Period =
      hour < 5 || hour >= 20
        ? Moon
        : hour < 12
          ? Sunrise
          : hour < 17
            ? Sun
            : Sunset;
  function silence() {
    stop();
    playing("");
  }
  function play(name: string, text: string, language = lang) {
    silence();
    say("");
    playing(name);
    const failed = () => {
      playing("");
      say(
        seniorText(
          language === p?.language && name === "plan" ? lang : language,
        ).failed,
      );
    };
    void speak(
      { language, additional_instruction: text, deviceOnly: true },
      1,
      failed,
      undefined,
      () => playing(""),
    ).catch(failed);
  }
  function help(language: string) {
    const w = seniorText(language);
    play(
      "help",
      [p ? w.guide : w.none, low ? w.low : "", w.camera].join(" "),
      language,
    );
  }
  function close() {
    silence();
    dialog.current?.close();
    ask(null);
  }
  useEffect(() => {
    close();
    say("");
    return stop;
  }, [p?.id, date]);
  useEffect(() => {
    if (pending) dialog.current?.showModal();
  }, [pending]);
  function report(value: "taken" | "missed") {
    if (!p || busy || value === status) return;
    ask(value);
    play("confirm", t[value] + ". " + t.confirm);
  }
  async function save() {
    if (!pending || busy || !p || date !== day()) return close();
    wait(true);
    silence();
    try {
      await run("report", { id: p.id, result: pending });
      close();
      play("saved", t.saved + ". " + t[pending]);
      say(t.saved + " · " + t[pending]);
    } catch {
      close();
      say(t.error);
    } finally {
      wait(false);
    }
  }
  const title = p ? [p.brand_name || p.generic_name, p.strength].join(" ") : "";
  const food =
    t.food[p?.food_instruction as keyof typeof t.food] || t.food.unspecified;
  return (
    <main className="senior" lang={lang}>
      <div className="sr-top">
        <div>
          <img src="/logo.svg" alt="MedMate" width="44" />
          <b>{t.mode}</b>
        </div>
        <label>
          <Languages />
          <select
            aria-label={t.languageName}
            value={lang}
            onChange={(e) => {
              const l = e.target.value;
              select(l);
              pref(key, l);
              help(l);
            }}
          >
            {Object.entries(languages).map(([id, v]) => (
              <option lang={id} key={id} value={id}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button
        className="sr-help"
        onClick={() => (voice === "help" ? silence() : help(lang))}
      >
        {voice === "help" ? (
          <>
            <Square />
            {t.stop}
          </>
        ) : (
          <>
            <Volume2 />
            {t.help}
          </>
        )}
      </button>
      {reminder && <p role="status">{t.reminder}</p>}
      {low && (
        <Link to="/Cabinet#inventory" className="sr-low">
          <TriangleAlert />
          {t.low}
        </Link>
      )}
      <section>
        <div className="sr-title">
          <h1>{t.today}</h1>
          {p && (
            <strong>
              {index + 1} / {plans.length}
            </strong>
          )}
        </div>
        {plans.length > 1 && (
          <div className="sr-pair">
            {[-1, 1].map((n) => (
              <button
                key={n}
                className="sr-alt"
                disabled={!plans[index + n]}
                onClick={() => choose(plans[index + n].id)}
              >
                {n < 0 ? (
                  <>
                    <ArrowLeft />
                    {t.previous}
                  </>
                ) : (
                  <>
                    {t.next}
                    <ArrowRight />
                  </>
                )}
              </button>
            ))}
          </div>
        )}
        {p ? (
          <article key={p.id}>
            <div className="sr-info" aria-live="polite">
              <div className="sr-photo">
                {p.url && badPhoto !== p.url ? (
                  <img src={p.url} alt={title} onError={() => broken(p.url)} />
                ) : (
                  <>
                    <ImageOff />
                    {t.photo}
                  </>
                )}
              </div>
              <div>
                <ClockFace numbered time={p.scheduled_time} />
                <b>
                  <Period />
                  {p.scheduled_time.slice(0, 5)} IST
                </b>
              </div>
            </div>
            <h2>{title}</h2>
            <p>
              {t.dose} · <b>{p.dose}</b> · {p.route}
            </p>
            <p>
              <Utensils /> {food}
            </p>
            {p.additional_instruction && (
              <>
                <button
                  className="sr-play"
                  onClick={() =>
                    voice === "plan"
                      ? silence()
                      : play("plan", p.additional_instruction, p.language)
                  }
                >
                  {voice === "plan" ? (
                    <>
                      <Square />
                      {t.stop}
                    </>
                  ) : (
                    <>
                      <Volume2 />
                      {t.listen} · {languages[p.language] || p.language}
                    </>
                  )}
                </button>
                <p className="sr-script" lang={p.language}>
                  {p.additional_instruction}
                </p>
              </>
            )}
            <p role="status" className="sr-report">
              {status === "taken" ? (
                <>
                  <Check />
                  {t.taken}
                </>
              ) : status === "missed" ? (
                <>
                  <X />
                  {t.missed}
                </>
              ) : (
                t.unknown
              )}
            </p>
            <div className="sr-pair">
              {(["taken", "missed"] as const).map((k) => (
                <button
                  key={k}
                  className={"sr-" + k}
                  aria-pressed={status === k}
                  disabled={busy || status === k}
                  onClick={() => report(k)}
                >
                  {k === "taken" ? <Check /> : <X />}
                  {t[k]}
                </button>
              ))}
            </div>
          </article>
        ) : (
          <p>{t.none}</p>
        )}
        {message && <p role="status">{message}</p>}
      </section>
      <div className="sr-pair">
        <Link to="/Cabinet">
          <Camera />
          {t.cabinet}
        </Link>
        <button className="sr-alt" onClick={exit}>
          <LogOut />
          {t.exit}
        </button>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="sr-confirm"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) close();
        }}
      >
        <h2 id="sr-confirm">{t.confirm}</h2>
        <p>
          {title} · {p?.scheduled_time.slice(0, 5)} IST
        </p>
        <strong>
          {pending === "taken" ? (
            <>
              <Check />
              {t.taken}
            </>
          ) : (
            <>
              <X />
              {t.missed}
            </>
          )}
        </strong>
        <button disabled={busy} onClick={save}>
          <Check />
          {t.yes}
        </button>
        <button className="sr-alt" disabled={busy} onClick={close}>
          <X />
          {t.cancel}
        </button>
      </dialog>
    </main>
  );
}
