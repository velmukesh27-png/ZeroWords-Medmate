import { RxHand } from "./RxHand";
import { useState, useRef } from "react";
export function Handwriting({
  url,
  add,
}: {
  url: string;
  add: (text: string) => void;
}) {
  const [compare, show] = useState(false);
  const [open, toggle] = useState(false),
    [top, T] = useState(20),
    [bottom, B] = useState(40),
    [left, L] = useState(0),
    [right, R] = useState(100);
  const [msg, say] = useState(""),
    [text, edit] = useState(""),
    [ready, set] = useState(false);
  const image = useRef<HTMLImageElement>(null);
  const controls = [
    ["Top", top, T, 0, bottom - 1],
    ["Bottom", bottom, B, top + 1, 100],
    ["Left", left, L, 0, right - 1],
    ["Right", right, R, left + 1, 100],
  ] as const;

  return (
    <div>
      <button
        type="button"
        className="light"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        Review handwriting
      </button>
      {open && (
        <div className="scanLine">
          <p>
            Highlight one line with the sliders and type what you see. Leave
            unclear wording for clarification.
          </p>
          <div style={{ position: "relative", overflow: "hidden" }}>
            <img
              ref={image}
              crossOrigin="anonymous"
              src={url}
              alt="Select a handwritten line"
              onLoad={() => set(true)}
              onError={() => {
                set(false);
                say("Image unavailable. Refresh or enter manually.");
              }}
              style={{
                display: "block",
                width: "100%",
                height: "auto",
                maxHeight: "none",
                maxWidth: "none",
                margin: 0,
              }}
            />
            <div
              style={{
                position: "absolute",
                top: top + "%",
                bottom: 100 - bottom + "%",
                left: left + "%",
                right: 100 - right + "%",
                outline: "2px solid #6546ed",
                boxShadow: "0 0 0 5000px #19113188",
              }}
            />
          </div>
          {controls.map(([label, value, change, min, max]) => (
            <label key={label}>
              {label} {value}%
              <input
                type="range"
                min={min}
                max={max}
                value={value}

                onChange={(e) => {
                  change(Number(e.target.value));
                  edit("");
                  say("");
                }}
              />
            </label>
          ))}
          <div role="status">{msg}</div>
          {ready && (
            <>
              <label>
                Type the selected line
                <input value={text} onChange={(e) => edit(e.target.value)} />
              </label>
              <button type="button" onClick={() => show(!compare)}>
                {compare ? "Hide examples" : "Compare handwriting"}
              </button>
              {compare && <RxHand query={text} compact />}
              <button
                type="button"
                disabled={!text.trim()}
                onClick={() => {
                  add(text.trim());
                  edit("");
                  say("Added for manual comparison below.");
                }}
              >
                Compare with catalogue
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
