import {
  stockSchema,
  saveStock,
  attachStock,
} from "../src/inventory-server.js";
import { cabinet, cabinetActions, hasCabinet } from "../src/cabinet-server.js";
import { catalogue } from "../src/india-server.js";
import { changeTablet, signMedia } from "../src/tablet-server.js";
import { z } from "zod";
const str = z.string().trim().min(1).max(400),
  id = z.uuid(),
  language = z.enum(["en", "ta", "hi", "te", "kn", "ml"]),
  toggle = z.object({ enabled: z.boolean() }),
  key = z.object({ id }),
  empty = z.object({});
const reviewedMedicine = z
  .object({
    medicine: id,
    dose: str,
    route: str,
    food: z.enum(["before", "after", "with", "empty", "unspecified"]),
    days: z.coerce.number().int().min(1).max(365),
    time: z.iso.time({ precision: -1 }),
    start: z.iso.date(),
    script: str,
    language,
    confirmed: z.literal(true),
  })
  .strict();
const side = z
  .string()
  .max(1900000)
  .regex(/^data:image\/(jpeg|png|webp);base64,/);
const schemas = {
  ...cabinetActions,
  stock: stockSchema,
  scanNames: empty.strict(),
  tablet: key
    .extend({
      front: side,
      back: side,
      credit: str,
      confirmed: z.literal(true),
    })
    .strict(),
  tabletReview: key
    .extend({ version: id, reject: z.boolean(), confirmed: z.literal(true) })
    .strict(),
  alerts: key.extend(toggle.shape),
  dismiss: key,
  workflows: empty,
  india: z
    .object({
      query: z.string().trim().min(2).max(100),
      form: z.string().max(25),
      details: z
        .object({
          name: z.string().max(100),
          maker: z.string().max(120),
          form: z.string().max(70),
          strength: z.string().max(30),
        })
        .strict()
        .optional(),
      offset: z.number().int().min(0).max(220000),
    })
    .strict(),
  nlm: empty.strict(),
  rxhand: empty.strict(),
  chennai: empty.strict(),
  state: empty,
  consent: toggle,
  invite: empty,
  handoff: key,
  redeem: z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }),
  accept: z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }),
  revoke: key,
  verify: key,
  reject: key,
  language: z.object({ language }),
  assign: key.extend({
    role: z.enum(["patient", "pharmacist", "caregiver", "administrator"]),
    confirmed: z.literal(true),
  }),
  approve: key.extend(reviewedMedicine.shape),
  publish: key
    .extend({
      revision: z.number().int().min(0),
      items: z
        .array(reviewedMedicine)
        .min(1)
        .max(15)
        .refine(
          (rows) =>
            new Set(rows.map((r) => r.medicine.toLowerCase())).size ===
            rows.length,
          "Duplicate medicine",
        ),
    })
    .strict(),
  report: key.extend({ result: z.enum(["taken", "missed"]) }),
  reminder: key.extend(toggle.shape),
  event: z.object({
    metric: z.enum(["view", "audio", "google", "email", "PWA"]),
  }),
  stats: z.object({
    from: z.iso.date(),
    to: z.iso.date(),
    language: language.or(z.literal("")),
  }),
  add: z.object({
    name: str,
    brand: str,
    strength: str,
    form: str,
    manufacturer: str,
    barcode: str.optional(),
    credit: str,
    source: z.url(),
    licence: str,
    image: z.string(),
  }),
  upload: z.object({ image: z.string(), confirmed: z.literal(true) }),
};

import express from "express";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
const env = process.env;
const base = env.VITE_SUPABASE_URL?.replace(/\/$/, "");
const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
app.get("/api/config", (_, res) => {
  if (
    !base ||
    !env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    !env.SUPABASE_SERVICE_ROLE_KEY
  )
    return res.status(503).json({ offline: true });
  res.json({
    url: base,
    key: env.VITE_SUPABASE_PUBLISHABLE_KEY,
    demo: false,
    speech: false,
    customVoice: false,
    planVoice: false,
  });
});
app.use(express.json({ limit: "4200kb" }));
app.post("/api/:action", async (req, res) => {
  const a = req.params.action as keyof typeof schemas;
  if (!Object.hasOwn(schemas, a)) return res.sendStatus(404);
  const token = req.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token || !base || !env.SUPABASE_SERVICE_ROLE_KEY)
    return res.sendStatus(401);
  const cloud = createClient(base, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const u = (await cloud.auth.getUser(token)).data.user?.id;
  if (!u) return res.sendStatus(401);
  const parsed = schemas[a].safeParse(req.body);
  if (!parsed.success)
    return res
      .status(400)
      .json({ error: "Check " + parsed.error.issues[0].path.join(".") });
  const d: any = parsed.data;
  async function call(action: string, payload: object) {
    const { data, error } = await cloud.rpc("medmate", {
      u,
      a: action,
      d: payload,
    });
    if (error) throw Error("Denied");
    return data;
  }
  if (a === "stock") {
    const actor = await call("state", {});
    if (actor.role !== "patient") return res.sendStatus(403);
    try {
      await saveStock(cloud.storage.from("medical"), u, actor, d);
      return res.json({ ok: true });
    } catch {
      return res
        .status(409)
        .json({
          error:
            "Stock was not confirmed. Reload and check the latest count before retrying.",
        });
    }
  }
  if (Object.hasOwn(cabinetActions, a)) {
    const { data: actor, error } = await cloud
      .from("user_roles")
      .select("role,profiles!user_roles_user_id_fkey!inner(account_status)")
      .eq("profiles.account_status", "active")
      .eq("user_id", u)
      .maybeSingle();
    if (error || !actor || (a !== "cabinetSend" && actor.role !== "patient"))
      return res.sendStatus(403);
    try {
      return res.json(
        await cabinet(
          cloud.storage.from("medical"),
          u,
          actor.role,
          a as keyof typeof cabinetActions,
          d,
        ),
      );
    } catch {
      return res.status(400).json({
        error:
          a === "cabinetSend"
            ? "Upload failed. Check the image and ask for a new invitation."
            : "Cabinet unavailable. Check your connection, photo and storage capacity.",
      });
    }
  }
  if (a === "india" || a === "scanNames") {
    const { data } = await cloud
      .from("user_roles")
      .select("role,profiles!user_roles_user_id_fkey!inner(account_status)")
      .eq("profiles.account_status", "active")
      .eq("user_id", u)
      .maybeSingle();
    if (!["administrator", "pharmacist"].includes(data?.role))
      return res.sendStatus(403);
    try {
      if (a === "scanNames") {
        const { names, makers } = await catalogue(cloud);
        return res.json({ names, makers });
      }
      return res.json(
        (await catalogue(cloud))(d.query, d.form, d.offset, d.details),
      );
    } catch {
      return res.status(503).json({
        error: "Indian catalogue unavailable. Retry or use Packages.",
      });
    }
  }
  if (a === "verify") {
    const { data: actor } = await cloud
      .from("user_roles")
      .select("role,profiles!user_roles_user_id_fkey!inner(account_status)")
      .eq("profiles.account_status", "active")
      .eq("user_id", u)
      .maybeSingle();
    if (actor?.role !== "pharmacist") return res.sendStatus(403);
    const { data } = await cloud
      .from("medicines")
      .select(
        "brand_name,manufacturer,generic_name,strength,dosage_form,medicine_images(image_storage_path)",
      )
      .eq("id", d.id)
      .maybeSingle();
    const photo = Array.isArray(data?.medicine_images)
      ? data.medicine_images[0]
      : (data?.medicine_images as { image_storage_path: string } | undefined);
    if (
      !data ||
      data.manufacturer === "MedMate QA" ||
      !photo?.image_storage_path ||
      (photo.image_storage_path.startsWith("pharmassist-v1/") &&
        ![
          data.brand_name,
          data.manufacturer,
          data.generic_name,
          data.strength,
          data.dosage_form,
        ].every((v) => v?.trim()))
    )
      return res
        .status(400)
        .json({ error: "This package is unavailable for verification." });
  }
  if (a === "tablet" || a === "tabletReview") {
    await changeTablet(cloud, await call("state", {}), u, d);
    return res.json({ ok: true });
  }
  if (a === "rxhand" || a === "nlm") {
    const prefix = a === "nlm" ? "archive1/" : "v3/";
    const actor = await call("state", {});
    if (!["administrator", "pharmacist"].includes(actor.role))
      return res.sendStatus(403);
    const store = cloud.storage.from(
      a === "nlm" ? "nlm-reference" : "rxhandbd",
    );
    const index = await store.download(prefix + "index.json");
    if (!index.data)
      return res.status(503).json({ error: "Reference unavailable." });
    const rows = JSON.parse(await index.data.text());
    const files = Array.from(
      { length: Math.ceil(rows.length / 64) },
      (_, i) => prefix + i + ".webp",
    );
    const links = await store.createSignedUrls(files, 1800);
    const map = new Map(links.data?.map((x) => [x.path, x.signedUrl]));
    if (files.some((x) => !map.get(x)))
      return res.status(503).json({ error: "Cannot open reference images." });
    return res.json({ rows, urls: files.map((x) => map.get(x)) });
  }
  if (a === "chennai") {
    const actor = await call("state", {});
    if (!["administrator", "pharmacist"].includes(actor.role))
      return res.sendStatus(403);
    const store = cloud.storage.from("medicine-packages");
    const { data, error } = await store.list("pharmassist-v1", { limit: 200 });
    if (error || !data?.length)
      return res
        .status(503)
        .json({ error: "Photo library unavailable. Try again." });
    const paths = data
      .filter((f) => /^[a-f0-9]{64}\.jpg$/.test(f.name))
      .map((f) => "pharmassist-v1/" + f.name);
    const links: Record<string, string> = {};
    for (let start = 0; start < paths.length; start += 80) {
      const batch = paths.slice(start, start + 80);
      const signed = await store.createSignedUrls(batch, 600);
      for (const f of signed.data || [])
        if (f.path && batch.includes(f.path) && f.signedUrl && !f.error)
          links[f.path.split("/")[1].slice(0, -4)] = f.signedUrl;
    }
    if (!Object.keys(links).length)
      return res.status(503).json({ error: "Cannot open the photo library." });
    return res.json({ links });
  }
  if (a === "workflows") {
    if ((await call("state", {})).role !== "administrator")
      return res.sendStatus(403);
    return res.json({ rows: [] });
  }
  if (a === "accept" || (a === "assign" && d.role !== "patient")) {
    const actor = await call("state", {});
    if (a === "assign" && actor.role !== "administrator")
      return res.sendStatus(403);
    if (
      (a === "assign" || actor.role === "patient") &&
      (await hasCabinet(
        cloud.storage.from("medical"),
        a === "accept" ? u : d.id,
      ))
    )
      return res.status(409).json({
        error:
          "This account has private cabinet photos or active links. Keep the patient role and use a separate account.",
      });
  }
  let code;
  if (["accept", "invite", "redeem", "handoff"].includes(a)) {
    code =
      a === "invite" || a === "handoff"
        ? randomBytes(32).toString("hex")
        : d.token;
    d.hash = createHash("sha256").update(code).digest("hex");
    delete d.token;
  }
  if (a === "upload" || a === "add") {
    if (
      (await call("state", {})).role !==
      (a === "add" ? "administrator" : "patient")
    )
      return res.sendStatus(403);

    if (!/^data:image\/(jpeg|png|webp);base64,/.test(d.image))
      return res.sendStatus(415);
    const bytes = await sharp(Buffer.from(d.image.split(",")[1], "base64"), {
      limitInputPixels: 40000000,
    })
      .rotate()
      .resize(2000, 2000, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "white" })
      .jpeg({ quality: 92 })
      .toBuffer();
    delete d.image;
    if (a === "upload") d.status = "manual";
    d.path = randomUUID() + ".jpg";
    const { error } = await cloud.storage
      .from(a === "add" ? "medicine-packages" : "medical")
      .upload(d.path, bytes, { contentType: "image/jpeg" });
    if (error)
      return res
        .status(502)
        .json({ error: "Upload failed. Check storage settings and retry." });
  }
  const result = await call(a, d);
  if (a === "state" && result.role === "administrator")
    result.providers = { Speech: "Device and offline voices" };
  if (a === "invite" || a === "handoff") result.token = code;
  if (a === "state") {
    if (result.library)
      result.library = result.library.filter(
        (row: any) => row.manufacturer !== "MedMate QA",
      );
    if (result.role === "caregiver" && result.alerts?.length) {
      const { data: updates } = await cloud
        .from("notifications")
        .select("id,message_reference")
        .eq("user_id", u)
        .in(
          "id",
          result.alerts.map((n: any) => n.id),
        );
      const allowed = new Set(result.plans.map((p: any) => p.id));
      for (const alert of result.alerts) {
        const ref = updates?.find((n) => n.id === alert.id)?.message_reference;
        if (allowed.has(ref)) alert.planId = ref;
      }
    }
    await Promise.all([
      signMedia(cloud, result),
      attachStock(cloud, u, result).catch(() => {
        result.inventoryUnavailable = true;
        delete result.refills;
      }),
    ]);
  }
  res.json(result);
});
app.use(
  (
    _: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    res.status(400).json({
      error:
        "Could not complete this action. Check the image, permissions and current prescription version.",
    });
  },
);
export default app;
