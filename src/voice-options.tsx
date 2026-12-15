import { useState } from "react";
import { stop, voiceOptions, recordedVoices, recordingSpeed } from "./speech";

export function VoiceOptions({
  language,
  reset,
  recorded = false,
}: {
  language: string;
  reset: () => void;
  recorded?: boolean;
}) {
  const [choice, set] = useState(() => voiceOptions(language));
  const [pace, setPace] = useState(() => recordingSpeed(language));
  function update(next: typeof choice) {
    stop();
    reset();
    set(next);
    try {
      localStorage.setItem("voice:" + language, JSON.stringify(next));
    } catch {
      /* private browsing */
    }
  }
  if (recorded)
    return (
      <div className="voiceOptions">
        <strong>ElevenLabs · {recordedVoices[language]}</strong>
        <label>
          Recording speed
          <select
            value={pace}
            onChange={(e) => {
              stop();
              reset();
              setPace(Number(e.target.value));
              try {
                localStorage.setItem(
                  "recording-speed:" + language,
                  e.target.value,
                );
              } catch {}
            }}
          >
            <option value={1}>Original</option>
            <option value={0.95}>Relaxed</option>
            <option value={0.85}>Slow</option>
          </select>
        </label>
      </div>
    );
  return (
    <div className="voiceOptions">
      <label>
        Voice
        <select
          value={choice.voice}
          onChange={(e) => update({ ...choice, voice: e.target.value })}
        >
          <option value="auto">Automatic</option>
          <option value="soft">Soft · offline</option>
          <option value="deep">Deep · offline</option>
        </select>
      </label>
      <label>
        Speaking pace
        <select
          value={choice.speed}
          onChange={(e) => update({ ...choice, speed: Number(e.target.value) })}
        >
          <option value={0.78}>Slow</option>
          <option value={0.9}>Relaxed</option>
          <option value={1}>Standard</option>
        </select>
      </label>
    </div>
  );
}
