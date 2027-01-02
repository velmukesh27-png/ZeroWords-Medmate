import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
test("Migrations and four roles: multi-medicine review, caregiver consent, alerts, revocation", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);create role anon;create role authenticated;create role service_role;create schema storage;create table storage.buckets(id text primary key,name text,public boolean);",
    );
    for (const f of fs
      .readdirSync("supabase/migrations")
      .filter((f) => f.endsWith(".sql"))
      .sort())
      await db.exec(fs.readFileSync("supabase/migrations/" + f, "utf8"));
    const [patient, helper, pharm, admin] = Array.from({ length: 4 }, () =>
      randomUUID(),
    );
    const call = async (u, a = "state", d = {}) =>
      (
        await db.query("select medmate($1,$2,$3::jsonb) as result", [
          u,
          a,
          JSON.stringify(d),
        ])
      ).rows[0].result;
    for (const u of [patient, helper, pharm, admin]) {
      await db.query("insert into auth.users values ($1,$2,'{}')", [
        u,
        u + "@example.invalid",
      ]);
      assert.equal((await call(u)).role, "patient");
    }
    await db.query(
      "update user_roles set role='administrator' where user_id=$1",
      [admin],
    );
    await call(admin, "assign", { id: pharm, role: "pharmacist" });
    assert.equal((await call(pharm)).role, "pharmacist");
    for (const brand of ["Example A", "Example B"])
      await call(admin, "add", {
        brand,
        name: brand,
        form: "Tablet",
        strength: "Demo",
        path: randomUUID() + ".jpg",
        manufacturer: "Training",
        source: "https://example.invalid",
        licence: "Test only",
        credit: "Test",
      });
    const meds = (await call(pharm)).library;
    assert.equal(meds.length, 2);
    for (const m of meds) await call(pharm, "verify", { id: m.id });
    await call(patient, "upload", {
      path: randomUUID() + ".jpg",
      status: "manual",
    });
    const id = (await call(pharm)).queue[0].id;
    const start = (
      await db.query("select (now() at time zone 'Asia/Kolkata')::date::text d")
    ).rows[0].d;
    const draft = {
      id,
      revision: 0,
      items: meds.map((m) => ({
        confirmed: true,
        medicine: m.id,
        food: "after",
        start,
        time: "09:00",
        days: 2,
        script: "For testing only",
        route: "Test",
        dose: "Test",
        language: "en",
      })),
    };
    await assert.rejects(call(patient, "publish", draft));
    await call(pharm, "publish", draft);
    await assert.rejects(call(pharm, "publish", draft));
    const plan = (await call(patient)).plans[0].id;
    assert.equal((await call(patient)).plans.length, 2);
    const hash = "a".repeat(64);
    await call(patient, "invite", { hash });
    await call(helper, "accept", { hash });
    const shared = await call(helper);
    assert.equal(shared.role, "caregiver");
    assert.equal(shared.plans.length, 2);
    await assert.rejects(call(helper, "accept", { hash }));
    await assert.rejects(call(helper, "report", { id: plan, result: "taken" }));
    const link = (await call(patient)).links[0].id;
    await call(patient, "alerts", { id: link, enabled: true });
    await call(patient, "report", { id: plan, result: "taken" });
    assert.equal((await call(helper)).alerts.length, 1);
    const alert = (await call(helper)).alerts[0];
    await call(helper, "dismiss", { id: alert.id });
    assert.equal((await call(helper)).alerts.length, 0);
    await call(patient, "report", { id: plan, result: "missed" });
    assert.equal(
      (await call(helper)).plans.find((p) => p.id === plan).reports[start],
      "missed",
    );
    await call(patient, "alerts", { id: link, enabled: false });
    assert.equal((await call(helper)).alerts.length, 0);
    await call(patient, "report", { id: plan, result: "taken" });
    assert.equal((await call(helper)).alerts.length, 0);
    await call(patient, "alerts", { id: link, enabled: true });
    await call(patient, "report", { id: plan, result: "missed" });
    assert.equal((await call(helper)).alerts.length, 1);
    await call(patient, "revoke", { id: link });
    const revoked = await call(helper);
    assert.equal(revoked.plans.length, 0);
    assert.equal(revoked.alerts.length, 0);
  } finally {
    await db.close();
  }
});
