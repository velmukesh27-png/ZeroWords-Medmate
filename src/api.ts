import { createClient } from "@supabase/supabase-js";
export const config = await fetch("/api/config")
  .then((r) => {
    if (!r.ok) throw Error("API unavailable");
    return r.json();
  })
  .then((c) => {
    if (!c.url || !c.key) throw Error("Missing settings");
    return { ...c, demo: false, customVoice: false, planVoice: false };
  })
  .catch(() => ({ offline: true }));
export const auth =
  config.demo || config.offline
    ? null
    : createClient(config.url, config.key).auth;
export async function api(action: string, data: object = {}) {
  const token = auth
    ? (await auth.getSession()).data.session?.access_token
    : undefined;
  const res = await fetch("/api/" + action, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(data),
  });
  const value = await res.json().catch(() => ({}));
  if (!res.ok)
    throw Error(
      value.error || "Could not complete request. Sign in again or retry.",
    );
  return value;
}
export const languages: Record<string, string> = {
  en: "English",
  ta: "தமிழ்",
  hi: "हिन्दी",
  te: "తెలుగు",
  kn: "ಕನ್ನಡ",
  ml: "മലയാളം",
};
export const day = (offset = 0) =>
  new Date(Date.now() + 19800000 + offset * 86400000)
    .toISOString()
    .slice(0, 10);
export type Row = Record<string, any>;
export type Props = {
  state: Row;
  run: (a: string, d?: object) => Promise<void>;
  page: string;
};
export async function read(file: File, maxLength = 4000000): Promise<string> {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    !file.size ||
    file.size > 5 * 1024 * 1024
  )
    throw Error("Choose a PNG, JPEG or WebP up to 5 MB.");
  if (file.size <= maxLength * 0.74)
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  const img = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas"),
      scale = Math.min(
        1,
        (maxLength < 4000000 ? 1200 : 2000) / Math.max(img.width, img.height),
      );
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.92, 0.84, 0.74]) {
      const url = canvas.toDataURL("image/jpeg", quality);
      if (url.length <= maxLength) return url;
    }
    throw Error("Please crop the image and try again.");
  } finally {
    img.close();
  }
}
