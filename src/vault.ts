import { type Row } from "./api";
async function key(password: string, salt: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function vault(password: string, state?: Row) {
  if (state) {
    const salt = crypto.getRandomValues(new Uint8Array(16)),
      iv = crypto.getRandomValues(new Uint8Array(12));
    const data = JSON.stringify({
      role: "patient",
      language: state.language,
      plans: state.plans
        .filter((p: Row) => p.approval_status === "approved")
        .map(({ url, backUrl, image_storage_path, ...p }: Row) => p),
      until: Date.now() + 86400000,
    });
    const bytes = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      await key(password, salt),
      new TextEncoder().encode(data),
    );
    localStorage.snapshot = JSON.stringify([
      ...salt,
      ...iv,
      ...new Uint8Array(bytes),
    ]);
    return;
  }
  const bytes = new Uint8Array(JSON.parse(localStorage.snapshot));
  const data = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.slice(16, 28) },
    await key(password, bytes.slice(0, 16)),
    bytes.slice(28),
  );
  const result = JSON.parse(new TextDecoder().decode(data));
  if (result.until < Date.now()) throw Error("Expired");
  return result;
}
