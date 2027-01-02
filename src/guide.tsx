import { StockBanner } from "./Inventory";
import { CareDashboard } from "./CareDashboard";
import { doseStatus, sharedPlans } from "./adherence";
import { stop, pause, resume, speak } from "./speech";
import { Practice } from "./practice";
import { useState, useEffect } from "react";
import {
  Sunrise,
  Sun,
  Sunset,
  Moon,
  Volume2,
  Pause,
  Play,
  Bell,
  Check,
  X,
  Utensils,
  CircleHelp,
  Printer,
  ArrowRight,
  Pill,
} from "lucide-react";
import { api, day, type Props, type Row, config } from "./api";
const words: Record<string, string[]> = {
  en: [
    "Today’s medicines",
    "Morning",
    "Afternoon",
    "Evening",
    "Night",
    "Listen",
    "Taken",
    "Missed",
    "Before food",
    "With food",
    "After food",
    "Empty stomach",
    "Food unspecified",
  ],
  ta: [
    "இன்றைய மருந்துகள்",
    "காலை",
    "மதியம்",
    "மாலை",
    "இரவு",
    "கேளுங்கள்",
    "எடுத்தேன்",
    "தவறியது",
    "உணவுக்கு முன்",
    "உணவுடன்",
    "உணவுக்குப் பின்",
    "வெறும் வயிறு",
    "உணவு குறிப்பு இல்லை",
  ],
  hi: [
    "आज की दवाएँ",
    "सुबह",
    "दोपहर",
    "शाम",
    "रात",
    "सुनें",
    "ली",
    "छूट गई",
    "खाने से पहले",
    "खाने के साथ",
    "खाने के बाद",
    "खाली पेट",
    "भोजन का निर्देश नहीं",
  ],
  te: [
    "నేటి మందులు",
    "ఉదయం",
    "మధ్యాహ్నం",
    "సాయంత్రం",
    "రాత్రి",
    "వినండి",
    "తీసుకున్నాను",
    "మర్చిపోయాను",
    "భోజనానికి ముందు",
    "భోజనంతో",
    "భోజనం తర్వాత",
    "ఖాళీ కడుపు",
    "సూచన లేదు",
  ],
  kn: [
    "ಇಂದಿನ ಔಷಧಿಗಳು",
    "ಬೆಳಗ್ಗೆ",
    "ಮಧ್ಯಾಹ್ನ",
    "ಸಂಜೆ",
    "ರಾತ್ರಿ",
    "ಕೇಳಿ",
    "ತೆಗೆದುಕೊಂಡೆ",
    "ತಪ್ಪಿದೆ",
    "ಊಟದ ಮೊದಲು",
    "ಊಟದ ಜೊತೆ",
    "ಊಟದ ನಂತರ",
    "ಖಾಲಿ ಹೊಟ್ಟೆ",
    "ಸೂಚನೆ ಇಲ್ಲ",
  ],
  ml: [
    "ഇന്നത്തെ മരുന്നുകൾ",
    "രാവിലെ",
    "ഉച്ച",
    "വൈകുന്നേരം",
    "രാത്രി",
    "കേൾക്കുക",
    "കഴിച്ചു",
    "വിട്ടുപോയി",
    "ഭക്ഷണത്തിന് മുമ്പ്",
    "ഭക്ഷണത്തോടൊപ്പം",
    "ഭക്ഷണത്തിന് ശേഷം",
    "വെറും വയറ്റിൽ",
    "നിർദ്ദേശമില്ല",
  ],
};
import { Bottle } from "./visual";
import { PrescriptionMedia } from "./prescription-media";
export function Guide({
  state,
  page,
  run,
  refresh,
}: Props & { refresh: () => Promise<void> }) {
  const [selected, choose] = useState("");
  const people = Object.keys(state.patients || {}),
    person = people.includes(selected) ? selected : people[0];
  const [period, filter] = useState(-1);
  function slot(p: Row) {
    const h = parseInt(p.scheduled_time);
    return h < 5 ? 3 : h < 12 ? 0 : h < 17 ? 1 : h < 20 ? 2 : 3;
  }
  const [date, set] = useState(day()),
    [volume, adjust] = useState(1),
    [error, say] = useState("");
  const w = words[state.language] || words.en;
  const patient = state.role === "patient" && !config.offline;
  const plans: Row[] = (
    state.role === "caregiver" ? sharedPlans(state.plans, person) : state.plans
  )
    .filter(
      (p: Row) =>
        (state.role !== "caregiver" || p.patient_id === person) &&
        p.approval_status === "approved" &&
        p.start_date <= date &&
        date <= p.end_date,
    )
    .sort((a: Row, b: Row) => a.scheduled_time.localeCompare(b.scheduled_time));
  function listen(p: Row) {
    say("");
    void speak(p, volume, () =>
      say("Could not play audio. Check browser audio settings and retry."),
    );
  }
  useEffect(() => {
    window.speechSynthesis?.getVoices();
    if (!config.offline) void api("event", { metric: "view" }).catch(() => {});
    return stop;
  }, []);
  useEffect(() => () => stop(), [person, date]);
  if (state.role === "caregiver" && !person && page === "Shared")
    return (
      <CareDashboard
        state={state}
        run={run}
        person={person}
        choose={choose}
        date={date}
        setDate={set}
        refresh={refresh}
      />
    );
  return (
    <>
      {page === "Shared" && (
        <CareDashboard
          state={state}
          run={run}
          person={person}
          choose={(id) => {
            choose(id);
            set(day());
            filter(-1);
          }}
          date={date}
          setDate={(d) => {
            set(d);
            filter(-1);
          }}
          refresh={refresh}
        />
      )}
      {state.role === "caregiver" && page !== "Shared" && (
        <section>
          <h2>People you support</h2>
          {person ? (
            <>
              <label>
                Shared schedule
                <select
                  aria-label="Shared schedule"
                  value={person}
                  onChange={(e) => {
                    choose(e.target.value);
                    filter(-1);
                  }}
                >
                  {people.map((id) => (
                    <option key={id} value={id}>
                      {state.patients[id]}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                {plans.length} scheduled ·{" "}
                {plans.filter((p) => p.reminder_enabled).length} reminders
                enabled · Read only
              </p>
            </>
          ) : (
            <p>Accept an invitation in Settings to see a shared plan.</p>
          )}
        </section>
      )}
      {page !== "Shared" && (
        <div className="hero">
          <small>
            {patient &&
              "Hello, " +
                (state.name || (config.demo ? "Anita" : "there")) +
                " · "}
            {date} · IST
          </small>
          <h1>{page === "Today" ? w[0] : page}</h1>
          <span>
            {plans.filter((p) => p.reports?.[date] === "taken").length} of{" "}
            {plans.length} reported taken
          </span>
        </div>
      )}
      {page === "Today" && patient && <StockBanner state={state} />}
      {page === "Today" && !plans.length && (
        <PrescriptionMedia
          state={state}
          plans={plans}
          volume={volume}
          adjust={adjust}
          w={w}
        />
      )}
      {page === "Calendar" && (
        <section>
          <input
            aria-label="Calendar date"
            type="date"
            value={date}
            onChange={(e) => set(e.target.value)}
          />
          <div className="week">
            {Array.from({ length: 7 }, (_, n) => day(n - 3)).map((d) => (
              <button
                className={date === d ? "" : "light"}
                key={d}
                onClick={() => set(d)}
              >
                {d.slice(-2)}
              </button>
            ))}
          </div>
        </section>
      )}
      {(page !== "Today" || plans.length > 0) && (
        <>
          <div className="timeline">
            {[Sunrise, Sun, Sunset, Moon].map((Icon, i) => (
              <button
                key={i}
                aria-pressed={period === i}
                onClick={() => filter(period === i ? -1 : i)}
              >
                <Icon />
                {w[i + 1]}
                <b>{plans.filter((p) => slot(p) === i).length}</b>
              </button>
            ))}
          </div>
          {period >= 0 && !plans.some((p) => slot(p) === period) && (
            <section>
              No plans for this time.{" "}
              <button className="light" onClick={() => filter(-1)}>
                Show all
              </button>
            </section>
          )}
          <div className="row tools">
            <h2>Schedule {page === "Shared" && "· " + date + " · IST"}</h2>
            <>
              <input
                aria-label="Volume"
                type="range"
                step=".1"
                min="0"
                max="1"
                value={volume}
                onChange={(e) => adjust(+e.target.value)}
              />
              {(state.role === "caregiver" || date !== day()) && (
                <>
                  <button className="light" aria-label="Pause" onClick={pause}>
                    <Pause />
                  </button>
                  <button
                    className="light"
                    aria-label="Resume"
                    onClick={resume}
                  >
                    <Play />
                  </button>
                </>
              )}
            </>
            <button
              className="light"
              aria-label="Print stickers"
              onClick={() => print()}
            >
              <Printer />
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {!plans.length && page !== "Today" && (
        <section>
          {state.role === "caregiver"
            ? "No approved medicines shared for this date."
            : "No approved medicines for this date."}
        </section>
      )}
      {plans
        .filter((p) => period === -1 || slot(p) === period)
        .map((p) => {
          const hour = parseInt(p.scheduled_time),
            n =
              hour < 5 ? 3 : hour < 12 ? 0 : hour < 17 ? 1 : hour < 20 ? 2 : 3,
            Icon = [Sunrise, Sun, Sunset, Moon][n],
            f = ["before", "with", "after", "empty", "unspecified"].indexOf(
              p.food_instruction,
            ),
            status = p.reports?.[date];
          const count =
              (Date.parse(date) - Date.parse(p.start_date)) / 86400000 + 1,
            total =
              (Date.parse(p.end_date) - Date.parse(p.start_date)) / 86400000 +
              1;
          return (
            <section className={"dose c" + n} key={p.id}>
              <div className="time">
                <Icon size={36} />
                <b>{p.scheduled_time.slice(0, 5)}</b>
                {w[n + 1]}
              </div>
              <div className="info">
                <div className="row">
                  {p.url ? (
                    <>
                      <img
                        width="86"
                        src={p.url}
                        alt={p.brand_name + " front"}
                      />
                      {p.backUrl && (
                        <img
                          width="86"
                          src={p.backUrl}
                          alt={p.brand_name + " back"}
                        />
                      )}
                    </>
                  ) : config.demo ? (
                    <Bottle name={p.generic_name} />
                  ) : (
                    <CircleHelp size={38} />
                  )}
                  <div>
                    <h2>
                      {p.generic_name} {p.strength}
                    </h2>
                    {p.brand_name} · {p.route}
                  </div>
                </div>
                <div className="row">
                  <strong>{p.dose}</strong>
                  {f === 4 ? (
                    <CircleHelp />
                  ) : f === 0 ? (
                    <>
                      <Pill />
                      <ArrowRight />
                      <Utensils />
                    </>
                  ) : f === 2 ? (
                    <>
                      <Utensils />
                      <ArrowRight />
                      <Pill />
                    </>
                  ) : (
                    <Utensils />
                  )}
                  {w[8 + f]}
                </div>
                <div className="row">
                  <progress value={count} max={total} /> Day {count} / {total}
                </div>
                <details>
                  <summary>Reviewed instructions · v{p.version}</summary>
                  {p.additional_instruction} · {p.attribution}
                </details>
              </div>
              <div className="actions">
                <div className="row">
                  {state.role !== "caregiver" && date === day() ? (
                    <Practice
                      reading
                      plan={p}
                      plans={plans}
                      label={w[5]}
                      volume={volume}
                    />
                  ) : (
                    <button onClick={() => listen(p)}>
                      <Volume2 />
                      {w[5]}
                    </button>
                  )}
                  {patient && date === day() && (
                    <button
                      className="light"
                      aria-label="Reminder"
                      aria-pressed={p.reminder_enabled}
                      onClick={() =>
                        run("reminder", {
                          id: p.id,
                          enabled: !p.reminder_enabled,
                        })
                      }
                    >
                      <Bell />
                      {p.reminder_enabled ? "Reminder on" : "Reminder off"}
                    </button>
                  )}
                </div>
                {patient && date === day() && (
                  <Practice reading plan={p} plans={plans} />
                )}
                {patient && date === day() ? (
                  <div className="row">
                    {["taken", "missed"].map((result, j) => (
                      <button
                        key={result}
                        aria-pressed={status === result}
                        className="light"
                        onClick={() => run("report", { id: p.id, result })}
                      >
                        {j ? <X /> : <Check />}
                        {w[j + 6]}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p>
                    {status === "taken"
                      ? "Reported taken"
                      : status === "missed"
                        ? "Reported missed"
                        : doseStatus(p, date) === "upcoming"
                          ? "Upcoming"
                          : "No report"}{" "}
                    · Reminder {p.reminder_enabled ? "on" : "off"}
                  </p>
                )}
              </div>
            </section>
          );
        })}
      {config.demo && (
        <a href="/packs/credits.txt" target="_blank" rel="noreferrer">
          Demo package photo credits
        </a>
      )}
      {page === "Calendar" && (
        <details>
          <summary>Plan history</summary>
          {state.plans
            .filter(
              (p: Row) => state.role !== "caregiver" || p.patient_id === person,
            )
            .map((p: Row) => (
              <p key={p.id}>
                {p.generic_name} · v{p.version} · {p.start_date} – {p.end_date}{" "}
                · {p.approval_status}
              </p>
            ))}
        </details>
      )}
    </>
  );
}
