/** @format */
import crypto from "crypto";

const ALGO = "aes-256-gcm";

function getKey() {
  const master = process.env.AI_KEYS_MASTER_KEY;
  if (!master) {
    throw new Error("Missing env: AI_KEYS_MASTER_KEY");
  }
  return crypto.createHash("sha256").update(master).digest(); // 32 bytes
}

export function encryptSecret(plain: string) {
  const key = getKey();
  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plain, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  // [iv | tag | encrypted]
  return Buffer.concat([iv, tag, encrypted]).toString("base64");
}

export function decryptSecret(encB64: string) {
  const key = getKey();
  const buf = Buffer.from(encB64, "base64");

  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const encrypted = buf.subarray(28);

  const decipher = crypto.createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);

  const plain = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return plain.toString("utf8");
}
