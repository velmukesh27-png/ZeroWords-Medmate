import init from "./voices/espeak-ng.js";

let loaded;
self.onmessage = async ({ data: { language, text, style, speed = 0.9 } }) => {
  try {
    if (
      !["en", "ta", "te", "kn", "ml", "hi"].includes(language) ||
      !text.trim()
    )
      throw Error();
    loaded ??= init().then((m) => new m.eSpeakNGWorker());
    const engine = await loaded;
    const variant = style === "deep" ? "+m3" : "+f3";
    if (
      engine.set_voice(language + variant) !== 0 &&
      engine.set_voice(language) !== 0
    )
      throw Error();
    engine.set_rate(Math.round(150 * speed));
    engine.set_pitch(style === "deep" ? 46 : 43);
    engine.set_range(42);
    const chunks = [];
    let size = 0;
    const sentences = text
      .replace(/[<>]/g, " ")
      .split(/(?<=[.!?।])\s+/u)
      .filter(Boolean);
    for (const sentence of sentences) {
      if (size) {
        const gap = new Int16Array(Math.round(engine.get_samplerate() * 0.13));
        chunks.push(gap);
        size += gap.length;
      }
      engine.synthesize(sentence, (samples) => {
        if (samples.length) {
          chunks.push(samples);
          size += samples.length;
        }
        return false;
      });
    }
    if (!size) throw Error();
    const pcm = new Int16Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      pcm.set(chunk, offset);
      offset += chunk.length;
    }
    self.postMessage({ pcm, rate: engine.get_samplerate() }, [pcm.buffer]);
  } catch {
    self.postMessage(null);
  }
};
