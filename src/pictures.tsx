import { SeniorEntry } from "./Senior";
import { StockBanner } from "./Inventory";
import { Link } from "react-router-dom";
import { Camera } from "lucide-react";
import { CabinetVoice } from "./Cabinet";
import { Practice, ClockFace } from "./practice";
import { countable } from "./practice-model";
import { Bottle } from "./visual";
import { PrescriptionMedia } from "./prescription-media";
import { TalkingLanguages } from "./talking";
import { stop } from "./speech";
import {
  Sunrise,
  Sun,
  Sunset,
  Moon,
  Check,
  X,
  Utensils,
  ArrowRight,
  Pill,
  BookOpen,
  HelpCircle,
  CircleOff,
  FlaskConical,
  CalendarDays,
} from "lucide-react";
import { day, config, api, type Props, type Row } from "./api";
import { useEffect } from "react";
export function Pictures({
  state,
  run,
  read,
  enter,
}: {
  state: Row;
  run: Props["run"];
  read: () => void;
  enter: () => void;
}) {
  const plans: Row[] = state.plans
    .filter(
      (p: Row) =>
        p.approval_status === "approved" &&
        p.start_date <= day() &&
        p.end_date >= day(),
    )
    .sort((a: Row, b: Row) => a.scheduled_time.localeCompare(b.scheduled_time));
  useEffect(() => {
    window.speechSynthesis?.getVoices();
    if (!config.offline) void api("event", { metric: "view" }).catch(() => {});
    return stop;
  }, []);
  return (
    <main className="pictures">
      <header>
        <img width="55" alt="MedMate" src="/logo.svg" />
        {config.demo && (
          <FlaskConical aria-label="Fictional training only" size={38} />
        )}
        <TalkingLanguages />
        <button aria-label="Reading view" onClick={read}>
          <BookOpen />
        </button>
      </header>
      {!config.offline && <SeniorEntry state={state} enter={enter} />}
      {!config.offline && (
        <div className="cab-shortcut">
          <Link to="/Cabinet">
            <Camera />
            My Medicine Cabinet
          </Link>
          <CabinetVoice language={state.language} />
        </div>
      )}
      {!config.offline && <StockBanner state={state} />}
      {!plans.length && (
        <PrescriptionMedia plans={plans} state={state} volume={1} pictureOnly />
      )}
      {!plans.length && (
        <button
          className="mx-auto"
          aria-label="No current plan. Open details"
          onClick={read}
        >
          <CalendarDays />
          <HelpCircle />
        </button>
      )}
      {plans.map((p) => {
        const h = parseInt(p.scheduled_time),
          n = h < 5 ? 3 : h < 12 ? 0 : h < 17 ? 1 : h < 20 ? 2 : 3,
          Light = [Sunrise, Sun, Sunset, Moon][n],
          f = p.food_instruction;
        const amount = countable(p.dose);
        return (
          <section key={p.id} className={"picture c" + n}>
            <div className="time">
              <Light size={48} />
              <ClockFace time={p.scheduled_time} />
            </div>
            <div className="pack">
              {p.url ? (
                <img src={p.url} alt="" aria-label={p.generic_name} />
              ) : config.demo ? (
                <>
                  {["Sample A", "Sample B", "Sample C"].includes(
                    p.generic_name,
                  ) ? (
                    <Bottle name={p.generic_name} />
                  ) : (
                    <HelpCircle />
                  )}
                </>
              ) : (
                <HelpCircle aria-label="Photo unavailable" />
              )}
            </div>
            <div className="signs">
              <div className="row" aria-label={p.dose}>
                {amount ? (
                  Array.from({ length: amount }, (_, j) => <Pill key={j} />)
                ) : (
                  <HelpCircle />
                )}
              </div>
              <div className="row" aria-label={f}>
                {f === "before" ? (
                  <>
                    <Pill />
                    <ArrowRight />
                    <Utensils />
                  </>
                ) : f === "after" ? (
                  <>
                    <Utensils />
                    <ArrowRight />
                    <Pill />
                  </>
                ) : f === "with" ? (
                  <>
                    <Utensils />
                    <Pill />
                  </>
                ) : f === "empty" ? (
                  <CircleOff />
                ) : (
                  <HelpCircle />
                )}
              </div>
              <progress
                aria-label="Course progress"
                value={Date.parse(day()) - Date.parse(p.start_date) + 86400000}
                max={
                  Date.parse(p.end_date) - Date.parse(p.start_date) + 86400000
                }
              />
            </div>
            <div className="actions">
              <div className="quizPair">
                <Practice plan={p} plans={plans} />
              </div>
              {!config.offline && (
                <div className="row">
                  {["taken", "missed"].map((result, j) => (
                    <button
                      key={result}
                      aria-label={result}
                      className="light"
                      aria-pressed={p.reports?.[day()] === result}
                      onClick={() => run("report", { id: p.id, result })}
                    >
                      {j ? <X /> : <Check />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        );
      })}
    </main>
  );
}
