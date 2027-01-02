import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  ListChecks,
  VolumeX,
  Check,
  Clock3,
  Play,
  Pause,
  Smartphone as SpeechLocal,
  HelpCircle,
  Moon,
  Package,
  Pill,
  RotateCcw,
  Sun,
  Sunrise,
  Sunset,
  Trophy,
  Utensils,
  Volume2,
  X,
} from "lucide-react";
import { config, languages, type Row } from "./api";
import { speak, stop, toggleSpeech } from "./speech";
import { Bottle } from "./visual";
import { countable, questions, type Question } from "./practice-model";
import prompts from "./practice-prompts.json";
import "./practice.css";

type Language = keyof typeof prompts;
const codes = Object.keys(prompts) as Language[];
import { TalkingLanguages, preference } from "./talking";
import { workshopPlan } from "./demo-review";
import { trainingVersion } from "./plan-language";
import cues from "./seed-cues.json";
import journey from "./journey-prompts.json";
const icons = [Package, Clock3, Pill, Utensils];
export function ClockFace({
  time,
  numbered = false,
}: {
  time: string;
  numbered?: boolean;
}) {
  const [h, m] = time.split(":").map(Number);
  return (
    <svg viewBox="0 0 100 100" width="80" aria-label={time}>
      <circle
        cx="50"
        cy="50"
        r="46"
        fill="white"
        stroke="currentColor"
        strokeWidth="4"
      />
      {Array.from({ length: 12 }, (_, j) =>
        numbered ? (
          <text
            key={j}
            x={50 + 36 * Math.sin((j * Math.PI) / 6)}
            y={50 - 36 * Math.cos((j * Math.PI) / 6)}
            fontSize="10"
            fontWeight="700"
            fill="currentColor"
            textAnchor="middle"
            dominantBaseline="central"
          >
            {j || 12}
          </text>
        ) : (
          <circle
            key={j}
            cx="50"
            cy="12"
            r="3"
            fill="currentColor"
            transform={"rotate(" + 30 * j + " 50 50)"}
          />
        ),
      )}
      {[h * 30 + m / 2, m * 6].map((angle, j) => (
        <path
          key={j}
          d={j ? (numbered ? "M50 50V23" : "M50 50V18") : "M50 50V29"}
          stroke="currentColor"
          strokeWidth={j ? 4 : 7}
          strokeLinecap="round"
          transform={"rotate(" + angle + " 50 50)"}
        />
      ))}
    </svg>
  );
}
function Choice({
  kind,
  value,
  plans,
}: {
  kind: number;
  value: string;
  plans: Row[];
}) {
  if (kind === 0) {
    const p = plans.find((x) => x.id === value);
    return p ? (
      <img src={p.url} alt={p.generic_name} />
    ) : (
      <Bottle name={value} />
    );
  }
  if (kind === 1) {
    const h = parseInt(value),
      Light =
        h < 5 || h >= 20 ? Moon : h < 12 ? Sunrise : h < 17 ? Sun : Sunset;
    return (
      <div className="quizClock">
        <Light />
        <ClockFace time={value} />
      </div>
    );
  }
  if (kind === 2)
    return (
      <div className="quizUnits">
        {Array.from({ length: Number(value) }, (_, i) => (
          <Pill key={i} />
        ))}
      </div>
    );
  return (
    <div className="quizMeal">
      {value === "before" ? <Pill /> : <Utensils />}
      {value !== "with" && <ArrowRight />}
      {value === "before" ? <Utensils /> : <Pill />}
    </div>
  );
}
export function Practice({
  plan,
  plans,
  reading = false,
  label,
  volume = 1,
}: {
  plan: Row;
  plans: Row[];
  reading?: boolean;
  label?: string;
  volume?: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [steps, setSteps] = useState<Question[]>([]);
  const [index, move] = useState(0);
  const [answer, choose] = useState("");
  const [language, select] = useState<Language>(
    codes.includes(plan.language) ? plan.language : "en",
  );
  const [failed, fail] = useState(false);
  const [phase, show] = useState<"listen" | "offer" | "quiz" | "original">(
    "listen",
  );
  const [cue, mark] = useState(0);
  const [paused, pause] = useState(false);
  const [playing, ready] = useState(false);
  const [local, setLocal] = useState(false);
  const active = steps[index],
    correct = active && answer === active.answer;
  const prompt = !active ? 6 : correct ? 4 : answer ? 5 : active.kind;
  const Icon = active ? icons[active.kind] : Trophy;
  const demo =
    !!config.demo ||
    (config.offline &&
      plan.brand_name === "Training only" &&
      plan.dosage_form === "Demo");
  const sequence = useRef(0);
  function say(n: number, lang = language) {
    const id = ++sequence.current;
    fail(false);

    const text = n === 5 ? journey[lang][2] : prompts[lang][n];
    const fallback = () => {
      if (id === sequence.current)
        void speak({ language: lang, additional_instruction: text }, 1, () =>
          fail(true),
        );
    };
    void speak(
      {
        language: lang,
        additional_instruction: text,
        previewAudio:
          n === 5
            ? "/journey/" + lang + "-" + 2 + ".mp3"
            : "/practice/" + lang + "-" + n + ".mp3",
      },
      1,
      fallback,
    );
  }
  function start() {
    show("quiz");
    const next = questions(plan, plans, demo);
    if (!next.length) return;
    setSteps(next);
    move(0);
    choose("");
    if (!dialog.current?.open) dialog.current?.showModal();
    say(next[0].kind);
  }
  useEffect(
    () => () => {
      if (sequence.current) stop();
    },
    [],
  );
  function advance() {
    move(index + 1);
    choose("");
    say(steps[index + 1]?.kind ?? 6);
  }
  function play(lang: Language, returnToQuiz = false, device = false) {
    const id = ++sequence.current;
    if (!dialog.current?.open) dialog.current?.showModal();
    select(lang);
    show("listen");
    mark(-1);
    pause(false);
    ready(false);
    fail(false);
    setLocal(device);
    const version = demo
      ? ((lang === plan.language ? workshopPlan(plan) : undefined) ??
        trainingVersion(plan, lang))
      : undefined;
    if (!version && plan.language !== lang) {
      stop();
      show("original");
      return;
    }
    if (version) mark(0);
    const portable = version?.clip;
    const generated =
      version &&
      !portable &&
      config.planVoice &&
      !(plan.hasRecording && lang === plan.language) &&
      !device;
    const translated = version && lang !== plan.language;
    if (
      !device &&
      config.customVoice &&
      version &&
      !portable &&
      !generated &&
      (translated || !plan.hasRecording)
    ) {
      stop();
      fail(true);
      return;
    }
    const voice = device
      ? {
          deviceOnly: true,
          language: lang,
          additional_instruction: translated
            ? version.script
            : plan.additional_instruction,
        }
      : portable
        ? {
            ...plan,
            language: lang,
            additional_instruction: version!.script,
            previewAudio: portable,
          }
        : generated
          ? {
              ...plan,
              language: lang,
              additional_instruction: version!.script,
              versionLanguage: lang,
            }
          : translated
            ? {
                language: lang,
                additional_instruction:
                  version?.script || plan.additional_instruction,
              }
            : plan;
    const finish = () => {
      if (sequence.current !== id) return;
      if (returnToQuiz) {
        show("quiz");
        choose("");
        say(active.kind, lang);
        return;
      }
      show("offer");
      ready(false);
    };
    void speak(
      voice,
      volume,
      () => {
        fail(true);
        ready(false);
      },
      (source) => {
        ready(true);
        setLocal(!source.includes("ElevenLabs"));
      },
      finish,
      (progress) => {
        if (sequence.current === id) {
          // Approximate phrase positions for the fixed templates only.
          if (!version) return;
          const points =
            portable && !device
              ? cues[portable.split("/").pop() as keyof typeof cues]
              : undefined;
          if (points) {
            mark(
              points.reduce(
                (active, [at, key]) => (progress >= at ? key : active),
                0,
              ),
            );
            return;
          }
          const short = version.clip?.includes("sample-audio");
          const seed = voice.additional_instruction.startsWith(
            "Training example only.",
          );
          if (seed) {
            mark(
              progress < 0.32
                ? 0
                : progress < 0.45
                  ? 2
                  : progress < 0.61
                    ? 1
                    : 3,
            );
            return;
          }
          mark(
            progress < 0.32
              ? 0
              : progress < (short ? 0.52 : 0.55)
                ? short
                  ? 1
                  : 2
                : progress < (short ? 0.71 : 0.84)
                  ? short
                    ? 2
                    : 1
                  : 3,
          );
        }
      },
    );
  }
  const count = countable(plan.dose);
  const values = [
    plan.url ? plan.id : demo ? plan.generic_name : "",
    plan.scheduled_time.slice(0, 5),
    count ? String(count) : "",
    ["after", "before", "with"].includes(plan.food_instruction)
      ? plan.food_instruction
      : "",
  ];
  const available = questions(plan, plans, demo).length > 0;
  return (
    <>
      <button
        type="button"
        className="planSpeaker"
        aria-label="Play reviewed instructions"
        onClick={() =>
          play(
            config.demo && workshopPlan(plan)
              ? plan.language
              : preference() || plan.language,
          )
        }
      >
        <Volume2 />
        {reading ? label : null}
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          className="practice"
          aria-label="Picture practice"
          onClose={() => {
            sequence.current = 0;
            stop();
            setSteps([]);
          }}
        >
          <div className="quizTop">
            <TalkingLanguages
              current={language}
              onChange={(lang) => {
                select(lang);
                if (phase === "quiz") say(prompt, lang);
                else play(lang);
              }}
            />
            {phase === "quiz" && (
              <div
                className="quizSteps"
                aria-label={
                  Math.min(index + 1, steps.length) + " of " + steps.length
                }
              >
                {steps.map((s, i) => (
                  <span
                    key={s.kind}
                    className={
                      i < index || (i === index && correct)
                        ? "passed"
                        : i === index
                          ? "current"
                          : ""
                    }
                  >
                    <Check />
                  </span>
                ))}
              </div>
            )}
            <button
              aria-label="Close practice"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          {phase === "original" ? (
            <div className="originalOnly">
              <VolumeX aria-label="Only the reviewed language is available for this plan" />
              <button
                aria-label={"Play original · " + languages[plan.language]}
                onClick={() => play(plan.language)}
              >
                <Volume2 />
              </button>
            </div>
          ) : phase !== "quiz" ? (
            <>
              <div className="listenGrid">
                {values.map((v, i) => (
                  <div
                    key={i}
                    className={
                      phase === "listen" && playing && cue === i ? "lit" : ""
                    }
                    aria-label={v || "See reviewed details"}
                  >
                    {v ? (
                      <Choice kind={i} value={v} plans={plans} />
                    ) : (
                      <HelpCircle />
                    )}
                  </div>
                ))}
              </div>
              {failed && phase === "listen" && (
                <div role="alert">
                  <VolumeX aria-label="Recording unavailable" />
                  <button
                    aria-label="Use device voice"
                    onClick={() => play(language, false, true)}
                  >
                    <SpeechLocal />
                    <Volume2 />
                  </button>
                </div>
              )}
              {local && playing && phase === "listen" && (
                <span role="status" aria-label="Device voice">
                  <SpeechLocal />
                </span>
              )}
              <div className="quizEnd playbackControls">
                <button
                  aria-label="Listen again"
                  onClick={() => play(language, false, local)}
                >
                  <RotateCcw />
                </button>
                {phase === "listen" && !failed && (
                  <button
                    aria-label="Pause or resume"
                    disabled={!playing}
                    onClick={() => {
                      toggleSpeech();
                      pause(!paused);
                    }}
                  >
                    {paused ? <Play /> : <Pause />}
                  </button>
                )}
                {phase === "offer" && (
                  <button
                    className="doneListening"
                    aria-label="Finish listening"
                    onClick={() => dialog.current?.close()}
                  >
                    <Check />
                  </button>
                )}
                {available && (
                  <button
                    className="optionalPractice"
                    aria-label="Start picture practice"
                    onClick={start}
                  >
                    <ListChecks />
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div
                className={
                  "quizHero " +
                  (!active || correct ? "success" : answer ? "retry" : "")
                }
                role="status"
                lang={language}
                aria-label={
                  prompt === 5
                    ? journey[language][2]
                    : prompts[language][prompt]
                }
              >
                <Icon />
                {active &&
                  (answer ? (
                    correct ? (
                      <Check />
                    ) : (
                      <RotateCcw />
                    )
                  ) : (
                    <HelpCircle />
                  ))}
              </div>
              <div className="quizTools">
                <button
                  aria-label={
                    answer && !correct
                      ? "Hear approved instructions"
                      : "Repeat voice guidance"
                  }
                  onClick={() =>
                    answer && !correct ? play(language, true) : say(prompt)
                  }
                >
                  {failed ? <HelpCircle /> : <Volume2 />}
                </button>
              </div>
              {active ? (
                <div className="quizChoices" key={index}>
                  {active.options.map((v) => (
                    <button
                      key={v}
                      aria-label={
                        plans.find((p) => p.id === v)?.generic_name ?? v
                      }
                      className={
                        v === answer ? (correct ? "right" : "wrong") : ""
                      }
                      disabled={!!correct}
                      onClick={() => {
                        choose(v);
                        say(v === active.answer ? 4 : 5);
                      }}
                    >
                      <Choice kind={active.kind} value={v} plans={plans} />
                      {v === answer && (
                        <span>{correct ? <Check /> : <X />}</span>
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="quizEnd">
                  <button aria-label="Practice again" onClick={start}>
                    <RotateCcw />
                  </button>
                  <button
                    aria-label="Finish practice"
                    onClick={() => dialog.current?.close()}
                  >
                    <Check />
                  </button>
                </div>
              )}
              {correct && (
                <button
                  className="quizNext"
                  aria-label="Next picture"
                  onClick={advance}
                >
                  <ArrowRight />
                </button>
              )}
            </>
          )}
        </dialog>,
        document.body,
      )}
    </>
  );
}
