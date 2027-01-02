// Run after pnpm build. This test uses only a loopback server and fictional data.
import { chromium } from "playwright";
import express from "express";
import assert from "node:assert/strict";
import { once } from "node:events";
import path from "node:path";
import { randomUUID } from "node:crypto";
const app = express();
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port;
const uid = randomUUID(),
  date = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const plans = ["09:45", "17:15"].map((scheduled_time, i) => ({
  id: randomUUID(),
  patient_id: uid,
  start_date: date,
  end_date: date,
  approval_status: "approved",
  scheduled_time,
  language: "en",
  brand_name: "Training " + (i + 1),
  generic_name: "Fictional",
  dose: "Test only",
  strength: "Demo",
  food_instruction: "after",
  route: "Example",
  additional_instruction: "Fictional example only. Do not take anything.",
  reports: {},
}));
let writes = 0;
app.use(express.json());
app.get("/api/config", (_, r) => r.json({ url: base, key: "test" }));
app.post("/api/state", (_, r) =>
  r.json({
    uid,
    role: "patient",
    plans,
    language: "en",
    inventory: { stock: { sample: { level: "low" } } },
  }),
);
app.post("/api/report", (req, r) => {
  plans.find((p) => p.id === req.body.id).reports[date] = req.body.result;
  writes++;
  r.json({});
});
app.post("/api/cabinet", (_, r) => r.json({ items: [], active: [] }));
app.post("/api/event", (_, r) => r.json({}));
app.use(express.static("dist"));
app.get("/Today", (_, r) => r.sendFile(path.resolve("dist/index.html")));
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || "chrome",
  });
  const p = await browser.newPage({
    viewport: { width: 360, height: 800 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript((uid) => {
    localStorage.setItem(
      "sb-127-auth-token",
      JSON.stringify({
        access_token: "test",
        refresh_token: "test",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: uid },
      }),
    );
    Object.defineProperty(window, "speechSynthesis", { value: undefined });
    window.samples = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer.getChannelData(0).some((x) => Math.abs(x) > 0.001))
        window.samples.push(this.buffer.duration);
      return start.apply(this, args);
    };
  }, uid);
  await p.goto(base + "/Today");
  const click = (s) => p.locator(s).click();
  await click(".senior-entry");
  await p.locator(".senior").waitFor();
  for (const [i, language] of ["en", "ta", "hi", "te", "kn", "ml"].entries()) {
    if (i === 0) await click(".sr-help");
    else await p.locator(".sr-top select").selectOption(language);
    await p.waitForFunction((n) => window.samples.length > n, i);
    assert.equal(await p.locator(".senior").getAttribute("lang"), language);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.ok(
      await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            ".senior button:not(dialog button),.senior a",
          ),
        ].every(
          (e) => e.offsetHeight >= 56 && e.scrollWidth <= e.clientWidth + 2,
        ),
      ),
    );
    console.log(language, "PASS audible waveform and narrow layout");
    await click(".sr-help");
  }
  await p.reload();
  assert.equal(await p.locator(".senior").getAttribute("lang"), "ml");
  await p.locator(".sr-top select").selectOption("en");
  await p.waitForFunction(() => window.samples.length === 1);
  await click(".sr-play");
  await p.waitForFunction(() => window.samples.length === 2);
  await click(".sr-title + .sr-pair button:last-child");
  assert.match(await p.locator(".senior article h2").innerText(), /Training 2/);
  await click(".sr-taken");
  await click("dialog .sr-alt");
  assert.equal(writes, 0);
  await click(".sr-taken");
  await click("dialog button:first-of-type");
  await p.locator('.sr-taken[aria-pressed="true"]').waitFor();
  assert.equal(writes, 1);
  assert.equal(plans[1].reports[date], "taken");
  await p.setViewportSize({ width: 1280, height: 900 });
  await p.reload();
  await p.locator(".sr-low").waitFor();
  if (process.env.SENIOR_PREVIEW)
    await p.screenshot({ path: process.env.SENIOR_PREVIEW, fullPage: true });
  await click(".senior > .sr-pair a");
  await click(".senior-entry");
  await click(".senior > .sr-pair .sr-alt");
  await p.locator(".senior-entry").waitFor();
  plans.length = 0;
  await p.reload();
  await click(".senior-entry");
  await p.locator(".senior section p").waitFor();
  assert.equal(await p.locator(".sr-taken").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS language and mode persistence, reviewed audio, navigation, cancel, save, exit and empty state",
  );
} finally {
  await browser?.close();
  server.close();
}
