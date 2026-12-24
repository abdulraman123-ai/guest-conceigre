import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function getEncryptionKey() {
  const raw = process.env.HOTEL_AI_ENCRYPTION_KEY?.trim() || "";
  if (!/^[0-9a-fA-F]{64}$/.test(raw)) {
    throw new Error("Per-hotel Gemini encryption is not configured on the server.");
  }
  return Buffer.from(raw, "hex");
}

export function encryptHotelGeminiKey(apiKey: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(apiKey, "utf8"), cipher.final()]);
  return {
    encrypted_key: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    auth_tag: cipher.getAuthTag().toString("base64"),
  };
}

export function decryptHotelGeminiKey(record: { encrypted_key: string; iv: string; auth_tag: string }) {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(record.iv, "base64")
  );
  decipher.setAuthTag(Buffer.from(record.auth_tag, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(record.encrypted_key, "base64")),
    decipher.final(),
  ]).toString("utf8");
  if (!decrypted || decrypted.length < 20 || decrypted.length > 256 || /\\s/.test(decrypted)) {
    throw new Error("The saved hotel's Gemini key is invalid. Reconnect it in Settings.");
  }
  return decrypted;
}

export function getGuestLoopInternalSecret() {
  const secret = process.env.GUESTLOOP_INTERNAL_SECRET?.trim() || "";
  if (secret.length < 40) throw new Error("GuestLoop's internal service secret is not configured.");
  return secret;
}
