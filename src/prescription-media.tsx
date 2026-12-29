import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ScanLine,
  ArrowRight,
  ClipboardCheck,
  Images,
  Volume2,
  AudioLines,
  ChevronLeft,
  ChevronRight,
  Sunrise,
  Sun,
  Sunset,
  Moon,
  Pause,
  Play,
  Utensils,
  HelpCircle,
  Pill,
  CircleOff,
  PackageOpen,
} from "lucide-react";
import { config, languages, type Row } from "./api";
import { pause, resume, speak, stop, sampleVoice } from "./speech";
import { VoiceOptions } from "./voice-options";
import { Bottle } from "./visual";
import "./media.css";
import { countable } from "./practice-model";

const help: Record<string, string> = {
  en: "There is no approved plan for today. Open Prescriptions to upload a photo or check its review status.",
  ta: "இன்று அங்கீகரிக்கப்பட்ட திட்டம் இல்லை. புகைப்படத்தைப் பதிவேற்ற அல்லது அதன் நிலையைப் பார்க்க மருந்துச் சீட்டுப் பகுதியைத் திறக்கவும்.",
  hi: "आज के लिए कोई स्वीकृत योजना नहीं है। फोटो अपलोड करने या समीक्षा की स्थिति देखने के लिए पर्चे का भाग खोलें।",
  te: "ఈ రోజు ఆమోదించిన ప్రణాళిక లేదు. ఫోటోను అప్‌లోడ్ చేయడానికి లేదా సమీక్ష స్థితిని చూడటానికి ప్రిస్క్రిప్షన్ విభాగాన్ని తెరవండి.",
  kn: "ಇಂದಿಗೆ ಅನುಮೋದಿತ ಯೋಜನೆ ಇಲ್ಲ. ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಲು ಅಥವಾ ಪರಿಶೀಲನೆಯ ಸ್ಥಿತಿ ನೋಡಲು ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್ ವಿಭಾಗ ತೆರೆಯಿರಿ.",
  ml: "ഇന്ന് അംഗീകരിച്ച പദ്ധതിയില്ല. ഫോട്ടോ അപ്‌ലോഡ് ചെയ്യാനോ അവലോകന നില അറിയാനോ കുറിപ്പടി വിഭാഗം തുറക്കുക.",
};
export function PrescriptionMedia({
  plans,
  state,
  w,
  volume,
  adjust,
  pictureOnly = false,
}: {
  plans: Row[];
  state: Row;
  w?: string[];
  volume: number;
  adjust?: (value: number) => void;
  pictureOnly?: boolean;
}) {
  const [selected, select] = useState(""),
    [error, say] = useState("");
  const plan = plans.find((p) => p.id === selected) ?? plans[0];
  const index = plans.indexOf(plan);
  const pending = state.queue?.some((q: Row) => q.status === "pending");
  const language = plan?.language ?? state.language;
  const hour = parseInt(plan?.scheduled_time);
  const slot = hour < 5 || hour >= 20 ? 3 : hour < 12 ? 0 : hour < 17 ? 1 : 2;
  const Light = [Sunrise, Sun, Sunset, Moon][slot];
  const food = ["before", "with", "after", "empty", "unspecified"].indexOf(
    plan?.food_instruction,
  );
  const count = countable(plan?.dose ?? "");
  const message = config.offline
    ? "No saved plan for today. Reconnect to check your schedule."
    : (help[language] ?? help.en);
  useEffect(() => {
    say("");
    return stop;
  }, [plan?.id, language]);
  const listen = () => {
    say("");
    void speak(
      plan ?? {
        language: config.offline ? "en" : language,
        additional_instruction: message,
      },
      volume,
      () =>
        say(
          "Could not play audio. Check browser audio settings or open the written guide.",
        ),
    );
  };
  const dose = count ? (
    <div className="units">
      {Array.from({ length: count }, (_, i) => (
        <Pill key={i} />
      ))}
    </div>
  ) : (
    <HelpCircle />
  );
  return (
    <section
      className="mediaGuide"
      aria-label="Prescription pictures and audio"
    >
      {!pictureOnly && (
        <div className="mediaTitle">
          <h2>
            <Images />
            Prescription pictures & audio
          </h2>
          {plans.length > 1 && (
            <div className="row">
              <button
                aria-label="Previous medicine"
                onClick={() =>
                  select(plans[(index + plans.length - 1) % plans.length].id)
                }
              >
                <ChevronLeft />
              </button>
              {index + 1} / {plans.length}
              <button
                aria-label="Next medicine"
                onClick={() => select(plans[(index + 1) % plans.length].id)}
              >
                <ChevronRight />
              </button>
            </div>
          )}
        </div>
      )}
      {plan && w ? (
        <div aria-live="polite">
          <h3>
            {plan.generic_name} · {plan.brand_name} · {plan.strength}
          </h3>
          <div className="pictureSteps">
            <div>
              {plan.url ? (
                <>
                  <img src={plan.url} alt={plan.brand_name + " front"} />
                  {plan.backUrl && (
                    <img src={plan.backUrl} alt={plan.brand_name + " back"} />
                  )}
                </>
              ) : config.demo ? (
                <Bottle name={plan.generic_name} />
              ) : (
                <PackageOpen />
              )}
              <span>
                {plan.url
                  ? "Tablet · both sides"
                  : config.demo
                    ? "Training"
                    : "No verified tablet photo"}
              </span>
            </div>
            <div>
              <Light />
              <b>{plan.scheduled_time.slice(0, 5)} IST</b>
              {w[slot + 1]}
            </div>
            <div>
              {dose}
              <b>{plan.dose}</b>
              {plan.route}
            </div>
            <div>
              <div className="foodSequence">
                {food === 0 ? (
                  <>
                    <Pill />
                    <ArrowRight />
                    <Utensils />
                  </>
                ) : food === 2 ? (
                  <>
                    <Utensils />
                    <ArrowRight />
                    <Pill />
                  </>
                ) : food === 1 ? (
                  <>
                    <Utensils />
                    <Pill />
                  </>
                ) : food === 3 ? (
                  <CircleOff />
                ) : (
                  <HelpCircle />
                )}
              </div>
              {w[8 + food]}
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="pictureSteps onboarding">
            <div>
              <ScanLine />
              {!pictureOnly && "Upload photo"}
            </div>
            <ArrowRight />
            <div>
              <ClipboardCheck />
              {!pictureOnly && "Pharmacist review"}
            </div>
            <ArrowRight />
            <div>
              <AudioLines />
              {!pictureOnly && "Pictures & voice"}
            </div>
          </div>
          {!pictureOnly && (
            <p>
              {config.offline
                ? message
                : pending
                  ? "Your prescription is awaiting pharmacist review."
                  : "No approved plan for today. Your pictures and narration will appear here after approval."}
            </p>
          )}
        </>
      )}
      {!pictureOnly && (
        <VoiceOptions
          recorded={
            !!plan &&
            ((!config.offline && plan.hasRecording) ||
              !!sampleVoice(plan.language, plan.additional_instruction))
          }
          key={language}
          language={language}
          reset={() => say("")}
        />
      )}
      <div className="mediaControls">
        <button
          aria-label={plan ? "Listen to this medicine" : "Listen to guide help"}
          onClick={listen}
        >
          <Volume2 />
          {!pictureOnly &&
            (plan ? w?.[5] + " · " + languages[language] : "Listen to help")}
        </button>
        {!pictureOnly && (
          <>
            <button aria-label="Pause" onClick={pause}>
              <Pause />
            </button>
            <button aria-label="Resume" onClick={resume}>
              <Play />
            </button>
            <input
              type="range"
              aria-label="Volume"
              min="0"
              max="1"
              step=".1"
              value={volume}
              onChange={(e) => adjust?.(+e.target.value)}
            />
          </>
        )}
        {!plan && !config.offline && (
          <Link to="/Prescriptions" aria-label="Open prescriptions">
            <ScanLine />
            {!pictureOnly && (pending ? "Check review" : "Prescriptions")}
          </Link>
        )}
      </div>
      {error && (
        <div role="alert">
          {pictureOnly ? <HelpCircle aria-label={error} /> : error}
        </div>
      )}
      {plan && (
        <details>
          <summary>Reviewed narration</summary>
          <p lang={language}>{plan.additional_instruction}</p>
        </details>
      )}
    </section>
  );
}
