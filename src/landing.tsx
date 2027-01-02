import { Install } from "./Mobile";
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Play,
  Pause,
  Sunrise,
  Sun,
  Moon,
  Volume2,
  ShieldCheck,
  Languages,
  HeartHandshake,
  ScanLine,
  Stethoscope,
  AudioLines,
  Users,
  ChartNoAxesCombined,
  UserRound,
  Menu,
  X,
  LockKeyhole,
  ChevronRight,
  Accessibility,
  Check,
  Utensils,
} from "lucide-react";
import { Brand } from "./auth";
import { config, languages } from "./api";
const lines: Record<string, string> = {
  en: "A picture guide to your medicines",
  ta: "உங்கள் மருந்துகளுக்கான பட வழிகாட்டி",
  hi: "आपकी दवाओं की चित्र मार्गदर्शिका",
  te: "మీ మందులకు చిత్ర మార్గదర్శి",
  kn: "ನಿಮ್ಮ ಔಷಧಿಗಳ ಚಿತ್ರ ಮಾರ್ಗದರ್ಶಿ",
  ml: "നിങ്ങളുടെ മരുന്നുകൾക്കുള്ള ചിത്ര വഴികാട്ടി",
};
const roles = [
  [
    "Patients",
    "See your day at a glance. Play reviewed instructions and mark how each dose went.",
    UserRound,
  ],
  [
    "Pharmacists",
    "Review the original prescription and verify the plan before publishing.",
    Stethoscope,
  ],
  [
    "Caregivers",
    "Follow a shared schedule and receive report updates with the patient’s permission.",
    HeartHandshake,
  ],
  [
    "Administrators",
    "Manage verified roles, review activity and explore de-identified usage trends.",
    ChartNoAxesCombined,
  ],
] as const;
export function Landing() {
  const [menu, open] = useState(false),
    [lang, set] = useState("ta");
  return (
    <div className="site">
      <div className="topline">
        <header className="wrap">
          <a href="/" aria-label="MedMate home">
            <Brand />
          </a>
          <div
            className={menu ? "siteLinks expanded" : "siteLinks"}
            onClick={() => open(false)}
          >
            <a href="#how">How it works</a>
            <a href="#portals">Portals</a>
            <a href="#languages">Languages</a>
            <a href="#privacy">Privacy</a>
          </div>
          <div className="entry">
            <Link to="/login">Sign in</Link>
            <Link className="cta" to="/register">
              Get started <ArrowRight />
            </Link>
            <button
              className="hamb"
              aria-label="Navigation"
              aria-expanded={menu}
              onClick={() => open(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </header>
      </div>
      <main>
        <div className="intro">
          <div className="wrap lead">
            <div className="copy">
              <div className="eyeline">
                <AudioLines /> Visual & voice medication guide
              </div>
              <h1>
                Understand
                <br />
                Medicines Without
                <br />
                <em>Reading a Word.</em>
              </h1>
              <p>
                Turn prescriptions into clear pictures, simple symbols and voice
                instructions in your language. Reviewed by a pharmacist, made
                for everyday life.
              </p>
              <div className="ctas">
                <Link className="cta" to={"/register"}>
                  {"Get started"} <ArrowRight />
                </Link>
                <a className="secondary" href="#how">
                  <Play size={16} fill="currentColor" />
                  See how it works
                </a>
              </div>
              <Install />
              <div className="trust">
                <span>
                  <ShieldCheck />
                  Pharmacist review
                </span>
                <span>
                  <Languages />6 languages
                </span>
              </div>
            </div>
            <div className="art">
              <img
                src="/companion.webp"
                fetchPriority="high"
                alt="A woman using her phone to follow a visual medicine plan"
              />
            </div>
          </div>
        </div>
        <div className="band wrap" id="how">
          <span className="kicker">How it works</span>
          <h2>From prescription to picture plan</h2>
          <div className="steps">
            {(
              [
                [
                  ScanLine,
                  "Upload a prescription",
                  "Upload a clear photo or use your camera.",
                ],
                [
                  Stethoscope,
                  "Get it checked",
                  "A pharmacist checks the medicine, timing, food instructions and narration.",
                ],
                [
                  AudioLines,
                  "See it. Hear it.",
                  "Follow the picture sequence, tap to listen and share your plan with a trusted caregiver.",
                ],
              ] as const
            ).map(([Icon, title, desc], i) => (
              <article key={title}>
                <i>
                  <Icon />
                </i>
                <h3>{title}</h3>
                <p>{desc}</p>
              </article>
            ))}
          </div>
        </div>
        <div className="languageBand" id="languages">
          <div className="wrap">
            <div>
              <span className="kicker">
                <Languages /> Language preview
              </span>
              <h2 lang={lang}>{lines[lang]}</h2>
              <p>
                Choose a language to preview the guide. Audio depends on the
                reviewed script and available voices.
              </p>
            </div>
            <div className="options">
              {Object.entries(languages).map(([k, v]) => (
                <button
                  key={k}
                  lang={k}
                  aria-pressed={lang === k}
                  onClick={() => set(k)}
                >
                  {v}
                  {lang === k && <Check />}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="band wrap" id="portals">
          <span className="kicker">Portals</span>
          <h2>One plan, four perspectives</h2>
          <div className="portalList">
            {roles.map(([title, desc, Icon], i) => (
              <Link key={title} to={"/login"}>
                <Icon />
                <h3>{title}</h3>
                <p>{desc}</p>
                <ArrowUpRight />
              </Link>
            ))}
          </div>
        </div>
        <div id="privacy">
          <div className="wrap assurance">
            <article>
              <ScanLine />
              <h3>Technology with human review</h3>
              <p>
                A pharmacist enters the details from your image and verifies
                every medicine before publication.
              </p>
            </article>
            <article>
              <LockKeyhole />
              <h3>Sharing stays in your hands</h3>
              <p>
                Use one-time invitations, revoke access and choose whether to
                contribute to aggregate statistics.
              </p>
            </article>
          </div>
        </div>
      </main>
      <footer className="wrap">
        <Brand />
        <span>© 2026 Zero Words MedMate</span>
        <a href="#how">How it works</a>
        <Link to="/login">Sign in</Link>
      </footer>
    </div>
  );
}
