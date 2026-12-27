import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function key() {
  const raw = process.env.HOTEL_AI_ENCRYPTION_KEY?.trim() || "";
  if (!/^[0-9a-fA-F]{64}$/.test(raw)) throw new Error("GuestLoop server encryption is not configured.");
  return Buffer.from(raw, "hex");
}

export function encryptGuestLoopSecret(value: string) {
  if (!value || value.length > 12000) throw new Error("The connection credential is empty or too large.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return {
    encrypted_payload: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    auth_tag: cipher.getAuthTag().toString("base64"),
  };
}

export function decryptGuestLoopSecret(record: { encrypted_payload: string; iv: string; auth_tag: string }) {
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(record.iv, "base64"));
  decipher.setAuthTag(Buffer.from(record.auth_tag, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(record.encrypted_payload, "base64")),
    decipher.final(),
  ]).toString("utf8");
  if (!decrypted || decrypted.length > 12000) throw new Error("The saved Supabase authorization could not be verified.");
  return decrypted;
}
