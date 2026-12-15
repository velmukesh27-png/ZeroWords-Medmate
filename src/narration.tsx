import { useEffect, useRef, useState } from "react";
import { config, type Row } from "./api";
import templates from "./narration.json";
import seedSpeech from "./seed-speech.json";
import scripts from "./sample-voices.json";
import { workshopRecording } from "./demo-review";
import { fictionalDraft } from "./fictional-voice";

// Gemma authored the sentence frames. Values stay literal and local.
function compose(form: HTMLFormElement, library: Row[]) {
  const read = (name: string) => String(data.get(name) ?? "").trim();
  const data = new FormData(form);
  const language = read("language") as keyof typeof templates;
  const text = templates[language];
  const item = library.find((g) => g.checked && g.id === read("medicine"));
  const date = form.elements.namedItem("start") as HTMLInputElement;
  const days = form.elements.namedItem("days") as HTMLInputElement;
  if (
    !item ||
    !text ||
    !date.valueAsDate ||
    !days.validity.valid ||
    !read("dose") ||
    !read("route") ||
    !read("food") ||
    !read("time")
  )
    return "";
  if (
    config.demo &&
    form.dataset.sampleId === item.id &&
    item.generic_name === "Sample A" &&
    item.brand_name === "Training only" &&
    read("dose") === "1 token" &&
    read("route") === "Simulation" &&
    read("food") === "unspecified" &&
    read("days") === "2" &&
    read("time") === "10:00" &&
    read("start") === form.dataset.sampleStart
  )
    return scripts[language];
  if (config.demo && form.dataset.exampleIndex !== undefined) {
    const i = Number(form.dataset.exampleIndex);
    if (
      item.id === form.dataset.exampleId &&
      item.generic_name === "Sample " + "ABC"[i] &&
      item.brand_name === "Training only" &&
      item.dosage_form === "Demo" &&
      item.strength === "—" &&
      read("time") === ["08:00", "13:30", "20:00"][i] &&
      read("food") === ["after", "with", "before"][i] &&
      read("days") === "7" &&
      read("start") === form.dataset.exampleStart &&
      read("dose") === "1 token" &&
      read("route") === "Simulation"
    )
      return seedSpeech[language][i];
  }
  if (config.demo) {
    const recording = workshopRecording(item, Object.fromEntries(data));
    if (recording) return recording.script;
    const script = fictionalDraft(item, {
      language,
      dose: read("dose"),
      route: read("route"),
      food: read("food"),
      time: read("time"),
      start: read("start"),
      days: read("days"),
    });
    if (script) return script;
  }
  const medicine = [
    item.generic_name,
    item.brand_name,
    item.strength,
    item.dosage_form,
  ]
    .filter((v) => v && v !== "—")
    .join(", ");
  const values: Record<string, string> = {
    medicine,
    dose: read("dose"),
    route: read("route"),
    time: read("time"),
    days: read("days"),
    food: text[read("food") as keyof typeof text],
    start: date.valueAsDate.toLocaleDateString(language + "-IN", {
      dateStyle: "long",
      timeZone: "UTC",
    }),
  };
  return (
    (config.demo ? text.warning + " " : "") +
    text.template.replace(/\{(\w+)\}/g, (_, key) => values[key])
  );
}

export function Narration({ library }: { library: Row[] }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  const [manual, setManual] = useState(false);
  const [stale, setStale] = useState(false);
  useEffect(() => {
    const field = ref.current!;
    const form = field.form!;
    const verify = form.querySelector<HTMLInputElement>(
      "input[type=checkbox]",
    )!;
    function loadSample() {
      const next = compose(form, library);
      verify.checked = false;
      field.value = next;
      field.setCustomValidity("");
      setDraft(next);
      setStale(false);
      setManual(false);
    }
    function update(event: Event) {
      if (
        event.target instanceof Element &&
        event.target.closest(".voiceOptions, .samplePlayer")
      )
        return;
      if (event.target === verify) return;
      verify.checked = false;
      if (event.target === field) {
        setManual(true);
        field.setCustomValidity(
          stale
            ? "Refresh the draft after changing the plan."
            : field.value.trim()
              ? ""
              : "Enter a narration.",
        );
        return;
      }
      const next = compose(form, library);
      setDraft(next);
      if (manual && field.value.trim()) {
        setStale(true);
        field.setCustomValidity("Refresh the draft after changing the plan.");
      } else {
        setManual(false);
        setStale(false);
        field.setCustomValidity("");
        field.value = next;
      }
    }
    form.addEventListener("input", update);
    form.addEventListener("load-sample", loadSample);
    return () => {
      form.removeEventListener("input", update);
      form.removeEventListener("load-sample", loadSample);
    };
  }, [library, manual, stale]);
  return (
    <>
      <label>
        Plan narration
        <textarea
          ref={ref}
          name="script"
          data-manual={manual}
          required
          rows={6}
          placeholder="Complete the fields above to draft the narration."
        />
      </label>
      <div className="draftNote">
        <strong>
          {config.customVoice
            ? "ElevenLabs · Fictional prescriptions"
            : "Local narration template"}
        </strong>
        {config.customVoice && (
          <p>
            Supported fictional plans use six language templates. Preview or
            approval generates audio for Sample A, B or C using the selected
            language. Use a numeric dose with tokens, tablets, capsules, mg, mL,
            drops or g. Enter Simulation, Oral or Topical as the route. Manual
            narration stays local. Each new recording uses one request.
          </p>
        )}
        <p role="status">
          {stale
            ? "Plan changed. Copy any edits you want to keep, then replace the draft before approval."
            : manual
              ? "Manual edits saved in this form. Check the wording before approval."
              : draft
                ? "Confirm the structured plan below. Manual wording stays in one language."
                : "The template fills automatically when all plan fields are complete."}
        </p>
        {manual && (
          <button
            className="light"
            type="button"
            disabled={!draft}
            onClick={() => {
              const field = ref.current!;
              field.value = draft;
              field.setCustomValidity("");
              field.form!.querySelector<HTMLInputElement>(
                "input[type=checkbox]",
              )!.checked = false;
              setManual(false);
              setStale(false);
            }}
          >
            Replace edits with current draft
          </button>
        )}
      </div>
    </>
  );
}
