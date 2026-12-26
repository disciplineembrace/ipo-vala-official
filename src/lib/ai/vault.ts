/**
 * AI API-KEY VAULT — AES-256-GCM encryption, server-side only.
 *
 * Keys are never stored in plaintext and never sent to the frontend:
 *   - encryptSecret() -> "v1:<iv hex>:<authTag hex>:<cipher hex>"
 *   - decryptSecret() reverses it; tampering fails the GCM auth check
 *   - The master secret comes from AI_ENCRYPTION_KEY (env, server only):
 *       · 64 hex chars  -> used directly as the 256-bit key
 *       · any other str -> scrypt-derived into a 256-bit key
 *   - No key configured => vault not ready => setKey API refuses to store.
 *
 * Import into edge/client bundles is forbidden by the node:crypto usage —
 * keep routes that use this module on the nodejs runtime.
 */
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from "node:crypto";

const SALT = "ipovala-ai-vault-v1";

function masterKey(): Buffer {
  const raw = process.env.AI_ENCRYPTION_KEY;
  if (!raw) {
    throw new Error(
      "AI_ENCRYPTION_KEY is not set on the server — storing AI API keys is disabled."
    );
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, "hex");
  return scryptSync(raw, SALT, 32);
}

export function vaultReady(): boolean {
  return Boolean(process.env.AI_ENCRYPTION_KEY);
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", masterKey(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${ct.toString("hex")}`;
}

export function decryptSecret(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("malformed ciphertext");
  }
  const [, ivHex, tagHex, ctHex] = parts;
  const decipher = createDecipheriv(
    "aes-256-gcm",
    masterKey(),
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const pt = Buffer.concat([
    decipher.update(Buffer.from(ctHex, "hex")),
    decipher.final(),
  ]);
  return pt.toString("utf8");
}

/** Frontend-safe hint, e.g. "AIza…9fK2". Never contains enough to recover. */
export function maskKey(key: string): string {
  const tail = key.slice(-4);
  const head = key.slice(0, 3);
  return `${head}…${tail}`;
}
