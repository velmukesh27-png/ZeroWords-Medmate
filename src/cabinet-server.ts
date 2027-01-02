import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import sharp from "sharp";

const hex = z.string().regex(/^[a-f0-9]{64}$/);
const photo = z
  .object({
    image: z
      .string()
      .max(3800000)
      .regex(/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/]+=*$/),
    kind: z.enum(["package", "prescription"]),
    confirmed: z.literal(true),
  })
  .strict();
export const cabinetActions = {
  cabinet: z.object({}).strict(),
  cabinetAdd: photo,
  cabinetDelete: z
    .object({
      file: z
        .string()
        .regex(/^(package|prescription)-(self|helper)-[a-f0-9-]{36}\.jpg$/),
    })
    .strict(),
  cabinetInvite: z.object({ confirmed: z.literal(true) }).strict(),
  cabinetCancel: z.object({ id: hex }).strict(),
  cabinetSend: photo
    .extend({ token: z.string().regex(/^up1\.[a-f0-9]{64}\.[a-f0-9]{64}$/) })
    .strict(),
};
type Action = keyof typeof cabinetActions;
type Bucket = ReturnType<SupabaseClient["storage"]["from"]>;
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const ttl = 600000;
const max = 30;
async function picture(data: string) {
  const img = sharp(Buffer.from(data.split(",")[1], "base64"), {
    limitInputPixels: 40000000,
    failOn: "error",
  });
  const meta = await img.metadata();
  if (!["png", "jpeg", "webp"].includes(meta.format) || (meta.pages || 1) > 1)
    throw Error("Invalid image");
  return img
    .rotate()
    .resize(2000, 2000, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "white" })
    .jpeg({ quality: 90 })
    .toBuffer();
}
export async function hasCabinet(store: Bucket, user: string) {
  const own = hash("medmate-cabinet-v1/" + user);
  for (const prefix of ["cabinet-v1/", "cabinet-access-v1/"]) {
    const { data, error } = await store.list(prefix + own, { limit: 100 });
    if (error) throw error;
    if (
      data.some(
        (f) =>
          prefix === "cabinet-v1/" ||
          Date.parse(f.created_at || "") + ttl > Date.now(),
      )
    )
      return true;
  }
  return false;
}
export async function cabinet(
  store: Bucket,
  user: string,
  role: string,
  action: Action,
  input: unknown,
) {
  const data = cabinetActions[action].parse(input) as {
    token?: string;
    id?: string;
    file?: string;
    image?: string;
    kind?: string;
  };
  const own = hash("medmate-cabinet-v1/" + user);
  if (action !== "cabinetSend" && role !== "patient")
    throw Error("Patient only");
  const target = data.token ? data.token.split(".")[1] : own;
  if (action === "cabinetSend" && own === target)
    throw Error("Use another account");
  const folder = "cabinet-v1/" + target,
    invites = "cabinet-access-v1/" + target;
  async function list(prefix: string) {
    const result = await store.list(prefix, {
      limit: 100,
      sortBy: { column: "created_at", order: "desc" },
    });
    if (result.error) throw result.error;
    return result.data;
  }
  async function remove(path: string) {
    const res = await store.remove([path]);
    if (res.error) throw res.error;
  }
  if (action === "cabinetDelete" && data.file) {
    await remove(folder + "/" + data.file);
    return { ok: true };
  }
  if (action === "cabinetCancel" && data.id) {
    await remove(invites + "/" + data.id + ".json");
    return { ok: true };
  }
  if (action === "cabinet" || action === "cabinetInvite") {
    const pending = await list(invites);
    const active = [];
    for (const f of pending) {
      if (!/^[a-f0-9]{64}\.json$/.test(f.name)) continue;
      const expires = Date.parse(f.created_at || "") + ttl;
      if (!(expires > Date.now())) await remove(invites + "/" + f.name);
      else active.push({ id: f.name.slice(0, -5), expires });
    }
    if (action === "cabinetInvite") {
      if (active.length >= 3) throw Error("Cancel an invitation first");
      const secret = randomBytes(32).toString("hex"),
        id = hash(secret),
        expires = Date.now() + ttl;
      const res = await store.upload(
        invites + "/" + id + ".json",
        Buffer.from(JSON.stringify({ expires })),
        { contentType: "application/json", upsert: false },
      );
      if (res.error) throw res.error;
      return { token: "up1." + own + "." + secret, id, expires };
    }
    const files = (await list(folder)).filter(
      (f) => cabinetActions.cabinetDelete.safeParse({ file: f.name }).success,
    );
    const links = files.length
      ? await store.createSignedUrls(
          files.map((f) => folder + "/" + f.name),
          300,
        )
      : { data: [], error: null };
    if (links.error) throw links.error;
    return {
      active,
      items: files.map((f) => ({
        file: f.name,
        created: f.created_at,
        url: links.data?.find((x) => x.path === folder + "/" + f.name)
          ?.signedUrl,
      })),
    };
  }
  if (!data.image) throw Error();
  let invitation = "";
  if (data.token) {
    invitation = invites + "/" + hash(data.token.split(".")[2]) + ".json";
    const current = await store.download(invitation);
    if (!current.data || current.error) throw Error("Invalid invitation");
    const { expires } = JSON.parse(await current.data.text());
    if (!Number.isFinite(expires) || expires <= Date.now())
      throw Error("Expired");
  }
  if ((await list(folder)).length >= max) throw Error("Full");
  const bytes = await picture(data.image);
  if (invitation) {
    // A non-overwriting move consumes the grant before any photo is stored.
    const claimed = "cabinet-used-v1/" + hash(invitation) + ".json";
    const result = await store.move(invitation, claimed);
    if (result.error) throw result.error;
    try {
      const record = await store.download(claimed);
      if (
        !record.data ||
        record.error ||
        !(JSON.parse(await record.data.text()).expires > Date.now())
      )
        throw Error("Expired");
    } finally {
      await remove(claimed);
    }
  }
  const path =
    folder +
    "/" +
    data.kind +
    "-" +
    (invitation ? "helper" : "self") +
    "-" +
    randomUUID() +
    ".jpg";
  const upload = await store.upload(path, bytes, {
    contentType: "image/jpeg",
    upsert: false,
  });
  if (upload.error) throw upload.error;
  return { ok: true };
}
