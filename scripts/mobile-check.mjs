import express from "express";
import { chromium } from "playwright";
import { once } from "node:events";
import assert from "node:assert/strict";
import path from "node:path";
import { randomUUID } from "node:crypto";
const app = express();
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const local = "http://127.0.0.1:" + server.address().port;
const base = process.argv.includes("--hosted")
  ? "https://zero-words-medmate.vercel.app"
  : local;
app.use(express.static("dist"));
app.get(/.*/, (_, r) => r.sendFile(path.resolve("dist/index.html")));
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const ctx = await browser.newContext({
    viewport: { width: 360, height: 820 },
    serviceWorkers: "block",
  });
  const page = await ctx.newPage();
  const uid = randomUUID(),
    now = new Date(Date.now() + 19800000).toISOString(),
    date = now.slice(0, 10);
  const plan = {
    id: randomUUID(),
    patient_id: uid,
    approval_status: "approved",
    start_date: date,
    end_date: date,
    scheduled_time: now.slice(11, 16),
    generic_name: "Training",
    brand_name: "Fictional example",
    language: "en",
    additional_instruction: "Fictional only.",
    reports: {},
    dose: "Test",
    food_instruction: "after",
    route: "Test",
    strength: "Example",
    version: 1,
  };
  let role = "patient",
    errors = [];
  const account = {
    id: uid,
    email: "long-example-account-for-testing@example.invalid",
    role: "patient",
  };
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    (uid) =>
      localStorage.setItem(
        "sb-127-auth-token",
        JSON.stringify({
          access_token: "example",
          refresh_token: "example",
          expires_at: Date.now() / 1000 + 3600,
          user: { id: uid },
        }),
      ),
    uid,
  );
  await page.route("**/api/**", (r) => {
    const a = new URL(r.request().url()).pathname.split("/").pop();
    const state = {
      role,
      uid,
      language: "en",
      name: "Example",
      accounts: [account],
      audit: [],
      growth: [],
      providers: {},
      consenting: 0,
      patients: { [uid]: account.email },
      links: [{ ...account, notify: true }],
      plans: [plan],
      inventory: { date, stock: {} },
      alerts: [],
      refills: [],
      cases: {},
      queue: [],
      library: [],
    };
    return r.fulfill({
      json:
        a === "config"
          ? { url: local, key: "test" }
          : a === "state"
            ? state
            : { rows: [], items: [], active: [], results: [], total: 0 },
    });
  });
  const paths = {
    patient: [
      "Today",
      "Settings",
      "Sharing",
      "Cabinet",
      "Prescriptions",
      "Calendar",
    ],
    caregiver: ["Shared", "Uploader", "Settings", "Calendar"],
    pharmacist: ["Review", "Library", "Settings"],
    administrator: ["Accounts", "Analytics", "Library", "Settings"],
  };
  for (const [key, urls] of Object.entries(paths)) {
    role = key;
    for (const url of urls) {
      await page.goto(base + "/" + url);
      await page
        .locator(".shell,.pictures")
        .first()
        .waitFor({ timeout: 15000 });
      for (const width of [320, 390, 768]) {
        await page.setViewportSize({ width, height: 820 });
        const bad = await page.evaluate(() =>
          document.documentElement.scrollWidth <= innerWidth + 1
            ? null
            : [...document.querySelectorAll("body *")]
                .filter((e) => e.getBoundingClientRect().right > innerWidth + 1)
                .slice(0, 6)
                .map((e) => [
                  e.tagName,
                  e.className?.baseVal ?? e.className,
                  Math.round(e.getBoundingClientRect().right),
                ]),
        );
        if (bad) {
          console.log(key, url, width, bad);
          errors.push(url + " overflow");
        }
      }
    }
    console.log("Checked", key, urls.length, "screens");
  }
  role = "patient";
  plan.reminder_enabled = true;
  plan.scheduled_time = new Date(Date.now() + 19800000)
    .toISOString()
    .slice(11, 16);
  await page.goto(base + "/Settings");
  await page.locator(".reminder-banner").waitFor();
  await page.reload();
  await page.locator(".mobile-settings").waitFor();
  assert.equal(await page.locator(".reminder-banner").count(), 0);
  await page.getByText("Install MedMate", { exact: true }).click();
  await page.getByText(/On iPhone/).waitFor();
  await ctx.grantPermissions([], { origin: base });
  await page.getByText("Enable device alerts", { exact: true }).click();
  await page.getByText(/Device notifications unavailable/).waitFor();
  console.log(
    "PASS scheduled reminder, reload suppression, fallback installation and unavailable notifications",
  );
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.close();
}
