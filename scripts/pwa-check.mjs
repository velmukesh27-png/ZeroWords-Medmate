import express from "express";
import { chromium } from "playwright";
import { once } from "node:events";
import assert from "node:assert/strict";
import path from "node:path";
const app = express();
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const local = "http://127.0.0.1:" + server.address().port;
const base = process.argv.includes("--hosted")
  ? "https://zero-words-medmate.vercel.app"
  : local;
app.use(express.static("dist"));
app.get("/api/config", (_, r) => r.json({ url: local, key: "test" }));
app.get(/.*/, (_, r) => r.sendFile(path.resolve("dist/index.html")));
let browser;
try {
  const ctx = (browser = await chromium.launchPersistentContext("", {
    channel: "chrome",
    viewport: { width: 390, height: 844 },
    permissions: ["notifications"],
  }));
  const page = await ctx.newPage();
  page.setDefaultTimeout(18000);
  page.on("pageerror", (e) => console.log("Page error", e.name));
  await page.goto(base + "/");
  await page.locator(".site").waitFor();
  await page.waitForFunction(
    () => navigator.serviceWorker.controller?.state === "activated",
  );
  const client = await ctx.newCDPSession(page);
  const manifest = await client.send("Page.getAppManifest");
  assert.equal(manifest.errors.filter((e) => e.critical).length, 0);
  const errors = (await client.send("Page.getInstallabilityErrors"))
    .installabilityErrors;
  console.log(
    "Installability",
    errors.map((e) => e.errorId),
  );
  const assets = await page.evaluate(async () => {
    const c = await caches.open(
      (await caches.keys()).find((k) => k.startsWith("medmate-live-")),
    );
    return (await c.keys()).map((x) => new URL(x.url).pathname);
  });
  assert.ok(
    assets.includes("/") &&
      assets.includes("/512.png") &&
      assets.includes("/voices/espeak-ng.data"),
  );
  assert.ok(
    !assets.some((x) => x.startsWith("/api/") || x.includes("storage/v1")),
  );
  console.log("PASS active worker and public-only cache", assets.length);
  const count = await page.evaluate(async () => {
    const r = await navigator.serviceWorker.ready;
    await r.showNotification("MedMate", {
      body: "Fictional test",
      tag: "medmate-check",
    });
    await r.showNotification("MedMate", {
      body: "Fictional test",
      tag: "medmate-check",
    });
    const list = await r.getNotifications({ tag: "medmate-check" });
    list.forEach((n) => n.close());
    return list.length;
  });
  console.log("Notification count", count);
  assert.equal(count, 1);
  await ctx.setOffline(true);
  await page.goto(base + "/Today", { waitUntil: "domcontentloaded" });
  await page
    .getByText(/You’re offline|Connection unavailable/)
    .first()
    .waitFor();
  console.log("PASS offline navigation fallback");
  await ctx.setOffline(false);
  await page.waitForTimeout(700);
  await page.goto(base + "/Today");
  console.log((await page.locator("body").innerText()).slice(0, 70));
  await page.locator('input[type="email"]').waitFor();
  console.log("PASS reconnect");
  assert.equal(errors.length, 0);
} finally {
  await browser?.close();
  server.close();
}
