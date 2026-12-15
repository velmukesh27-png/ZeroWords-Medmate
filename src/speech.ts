import { api, config, type Row } from "./api";
import scripts from "./sample-voices.json";
export const recordedVoices: Record<string, string> = {
  ta: "Anila",
  en: "Nishi",
  hi: "Jia",
  te: "NMB",
  kn: "Aisiri",
  ml: "Karthika",
};
export function recordingSpeed(language: string) {
  try {
    const pace = Number(localStorage.getItem("recording-speed:" + language));
    if ([0.85, 0.95, 1].includes(pace)) return pace;
  } catch {}
  return 1;
}
export function sampleVoice(language: string, script: string) {
  if (
    !Object.hasOwn(scripts, language) ||
    scripts[language as keyof typeof scripts] !== script
  )
    return;
  return "/sample-audio/" + language + ".mp3";
}
export function voiceOptions(language: string) {
  let settings;
  try {
    settings = JSON.parse(localStorage.getItem("voice:" + language) || "{}");
  } catch {}
  return {
    voice:
      settings?.voice === "soft" || settings?.voice === "deep"
        ? String(settings.voice)
        : "auto",
    speed: [0.78, 0.9, 1].includes(settings?.speed)
      ? Number(settings.speed)
      : 0.9,
  };
}

// Speech only. Keep numbers and the reviewed text unchanged.
const units: Record<string, string[]> = {
  en: ["milligrams", "millilitres"],
  ta: ["மில்லிகிராம்", "மில்லிலிட்டர்"],
  hi: ["मिलीग्राम", "मिलीलीटर"],
  te: ["మిల్లీగ్రాములు", "మిల్లీలీటర్లు"],
  kn: ["ಮಿಲಿಗ್ರಾಂ", "ಮಿಲಿಲೀಟರ್"],
  ml: ["മില്ലിഗ്രാം", "മില്ലിലിറ്റർ"],
};
export function spokenText(text: string, language: string) {
  const words = units[language];
  return words
    ? text.replace(
        /(\d)\s*(mg|ml|mL)(?=$|[\s,;।!?]|\.(?!\w))/gu,
        (_, digit, unit) => digit + " " + words[unit === "mg" ? 0 : 1],
      )
    : text;
}
let audio: HTMLAudioElement | undefined,
  sequence = 0;
let worker: Worker | undefined, context: AudioContext | undefined;
let ticker: number | undefined;
export function stop() {
  window.clearInterval(ticker);
  sequence++;
  worker?.terminate();
  worker = undefined;
  if (context) void context.close();
  context = undefined;
  audio?.pause();
  audio = undefined;
  window.speechSynthesis?.cancel();
}
export function pause() {
  if (context) return void context.suspend();
  if (audio) audio.pause();
  else window.speechSynthesis?.pause();
}
export function resume() {
  if (context) return void context.resume();
  if (audio) void audio.play();
  else window.speechSynthesis?.resume();
}
export function toggleSpeech() {
  if (context) return context.state === "suspended" ? resume() : pause();
  if (audio ? audio.paused : window.speechSynthesis?.paused) resume();
  else pause();
}
export async function speak(
  plan: Row,
  volume: number,
  onFailure: () => void,
  onStart?: (source: string) => void,
  onEnd?: () => void,
  progress?: (part: number) => void,
) {
  stop();
  const current = sequence;
  const { voice: style, speed } = voiceOptions(plan.language);
  const text = spokenText(plan.additional_instruction, plan.language);
  const record = () => {
    if (plan.id && !config.offline)
      void api("event", { metric: "audio" }).catch(() => {});
  };
  const clip = plan.deviceOnly
    ? undefined
    : sampleVoice(plan.language, plan.additional_instruction);
  let url = clip || plan.previewAudio;
  if (!url && plan.versionLanguage && !config.offline) {
    url = await api("planVoice", {
      id: plan.id,
      language: plan.versionLanguage,
    })
      .then((r) => r.url)
      .catch(() => undefined);
    if (sequence !== current) return;
    if (!url) return onFailure();
  }
  if (!url && plan.id && plan.hasRecording && !config.offline) {
    url = await api("voice", { id: plan.id })
      .then((d) => d.url)
      .catch(() => undefined);
    if (sequence !== current) return;
    if (!url) return onFailure();
  }
  if (plan.playExample && !url) return onFailure();
  if (
    !url &&
    style === "auto" &&
    !config.offline &&
    config.speech &&
    (plan.id || plan.preview)
  ) {
    const request = plan.id
      ? api("voice", { id: plan.id })
      : api("previewVoice", {
          language: plan.language,
          script: plan.additional_instruction,
        });
    url = await request.then((d) => d.url).catch(() => undefined);
  }
  if (sequence !== current) return;
  if (url) {
    const player = (audio = new Audio(url));
    player.volume = volume;
    player.playbackRate = recordingSpeed(plan.language);
    player.preservesPitch = true;
    const fail = () => {
      if (current !== sequence) return;
      stop();
      onFailure();
    };
    player.onerror = fail;
    player.ontimeupdate = () => {
      if (current === sequence && player.duration)
        progress?.(player.currentTime / player.duration);
    };
    try {
      await player.play();
      if (sequence !== current) return;
      player.onended = () => {
        if (current === sequence) onEnd?.();
      };
      onStart?.(
        clip || plan.previewAudio || plan.hasRecording
          ? "ElevenLabs · " + recordedVoices[plan.language]
          : "ElevenLabs",
      );
      record();
      return;
    } catch {
      return fail();
    }
  }
  const voices =
    window.speechSynthesis
      ?.getVoices()
      .filter(
        (v) =>
          v.localService &&
          v.lang.toLowerCase().split(/[-_]/)[0] === plan.language,
      ) ?? [];
  const voice = voices.find((v) => /[-_]in$/i.test(v.lang)) ?? voices[0];
  const offlineVoice = () => {
    if (current !== sequence) return;
    const fail = () => {
      if (current !== sequence) return;
      stop();
      onFailure();
    };
    try {
      const ctx = (context = new AudioContext());
      void ctx.resume().catch(fail);
      const task = (worker = new Worker("/speech-worker.js", {
        type: "module",
      }));
      task.onerror = fail;
      task.onmessage = ({ data }) => {
        if (current !== sequence) return;
        task.terminate();
        worker = undefined;
        if (!data) return fail();
        try {
          const buffer = ctx.createBuffer(1, data.pcm.length, data.rate);
          const samples = buffer.getChannelData(0);
          for (let i = 0; i < samples.length; i++)
            samples[i] = data.pcm[i] / 32768;
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          const gain = ctx.createGain();
          gain.gain.value = volume;
          // Reduce buzzy upper harmonics and level loud syllables without shifting pitch.
          const shelf = ctx.createBiquadFilter();
          shelf.type = "highshelf";
          shelf.frequency.value = 3700;
          shelf.gain.value = -3.5;
          const level = ctx.createDynamicsCompressor();
          level.threshold.value = -18;
          level.knee.value = 12;
          level.ratio.value = 2;
          level.attack.value = 0.008;
          level.release.value = 0.15;
          source
            .connect(shelf)
            .connect(level)
            .connect(gain)
            .connect(ctx.destination);
          source.onended = () => {
            if (current !== sequence) return;
            stop();
            onEnd?.();
          };
          const start = ctx.currentTime;
          if (progress)
            ticker = window.setInterval(
              () => progress((ctx.currentTime - start) / buffer.duration),
              150,
            );
          source.start();
          onStart?.("Offline voice");
          record();
        } catch {
          fail();
        }
      };
      task.postMessage({
        language: plan.language,
        text,
        style,
        speed,
      });
    } catch {
      fail();
    }
  };
  if (!voice || style !== "auto") return offlineVoice();
  const msg = new SpeechSynthesisUtterance(text);
  msg.onboundary = (e) => {
    if (current === sequence) progress?.(e.charIndex / text.length);
  };
  msg.rate = speed;
  msg.voice = voice;
  msg.lang = voice.lang;
  msg.volume = volume;
  msg.onstart = () => {
    if (current === sequence) {
      record();
      onStart?.("Device voice");
    }
  };
  msg.onend = () => {
    if (current === sequence) onEnd?.();
  };
  msg.onerror = offlineVoice;
  speechSynthesis.speak(msg);
}
