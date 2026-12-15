import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { VolumeX, Speech, ChevronDown, Volume2, Check, X } from "lucide-react";
import { languages } from "./api";
import { speak, stop } from "./speech";
import journey from "./journey-prompts.json";
export type Language = keyof typeof journey;
export function preference() {
  try {
    const lang = localStorage.getItem("medmate.audioLanguage");
    if (lang && Object.hasOwn(journey, lang)) return lang as Language;
  } catch {}
}
export function TalkingLanguages({
  onChange,
  current,
}: {
  onChange?: (lang: Language) => void;
  current?: Language;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const [pick, set] = useState<Language | undefined>(current || preference());
  const [failed, fail] = useState(false);
  const [saved, save] = useState(!!preference());
  function finish() {
    stop();
    box.current?.close();
    if (pick) {
      try {
        localStorage.setItem("medmate.audioLanguage", pick);
      } catch {}
      save(true);
      onChange?.(pick);
    }
  }
  return (
    <>
      <button
        type="button"
        aria-label="Choose spoken language"
        aria-haspopup="dialog"
        className={"talkMenu" + (!saved ? " discover" : "")}
        onClick={() => {
          stop();
          set(current || preference());
          fail(false);
          box.current?.showModal();
        }}
      >
        <Speech />
        <ChevronDown />
      </button>
      {createPortal(
        <dialog
          className="practice languageSheet"
          aria-label="Spoken language"
          ref={box}
          onClose={(e) => e.stopPropagation()}
          onCancel={(e) => {
            e.stopPropagation();
            stop();
            if (current) onChange?.(current);
          }}
        >
          <div className="quizTop">
            <Speech />
            <button
              aria-label="Cancel language selection"
              onClick={() => {
                stop();
                box.current?.close();
                if (current) onChange?.(current);
              }}
            >
              <X />
            </button>
          </div>
          <div className="voiceGrid">
            {(Object.keys(journey) as Language[]).map((lang) => (
              <button
                type="button"
                key={lang}
                lang={lang}
                aria-pressed={pick === lang}
                onClick={() => {
                  set(lang);
                  fail(false);
                  void speak(
                    {
                      language: lang,
                      previewAudio: "/journey/" + lang + "-0.mp3",
                      additional_instruction: journey[lang][0],
                    },
                    1,
                    () => fail(true),
                  );
                }}
              >
                <Volume2 />
                {languages[lang]}
                {pick === lang && <Check />}
              </button>
            ))}
          </div>
          {failed && <VolumeX role="alert" aria-label="Preview unavailable" />}
          <button
            className="quizNext"
            disabled={!pick}
            aria-label="Use this language"
            onClick={finish}
          >
            <Check />
          </button>
        </dialog>,
        document.body,
      )}
    </>
  );
}
