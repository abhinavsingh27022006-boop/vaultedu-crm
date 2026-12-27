import crypto from "node:crypto";

const AES_ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const SCRYPT_KEYLEN = 64;

function getEncryptionKey(): Buffer {
  const keyHex = process.env.ENCRYPTION_KEY;
  if (!keyHex || !/^[0-9a-fA-F]{64}$/.test(keyHex)) {
    throw new Error(
      "ENCRYPTION_KEY must be set as a 64-character hex string (32 bytes)."
    );
  }
  return Buffer.from(keyHex, "hex");
}

function normalizePhoneLast10(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length < 10) {
    throw new Error("Phone number must contain at least 10 digits.");
  }
  return digits.slice(-10);
}

/**
 * Encrypts sensitive PII using AES-256-GCM.
 * Returns `ivHex:authTagHex:cipherHex`.
 */
export function encryptPII(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(AES_ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypts AES-256-GCM ciphertext produced by `encryptPII`.
 * Throws an explicit error if the ciphertext is malformed, tampered with, or key is missing.
 */
export function decryptPII(ciphertext: string): string {
  const key = getEncryptionKey();
  const parts = ciphertext.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted PII format.");
  }
  const [ivHex, authTagHex, cipherHex] = parts;
  if (!ivHex || !authTagHex || !cipherHex) {
    throw new Error("Malformed encrypted PII payload.");
  }
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  const encrypted = Buffer.from(cipherHex, "hex");

  const decipher = crypto.createDecipheriv(AES_ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

/**
 * Computes a deterministic HMAC-SHA256 lookup hash of the normalized 10-digit phone number
 * for deduplication without exposing raw phone numbers.
 */
export function hashPhoneLookup(rawPhone: string): string {
  const key = getEncryptionKey();
  const normalized = normalizePhoneLast10(rawPhone);
  return crypto.createHmac("sha256", key).update(normalized, "utf8").digest("hex");
}

/**
 * Computes a deterministic HMAC-SHA256 lookup hash of a lowercased, trimmed email
 * for student account login/deduplication without storing plaintext email.
 */
export function hashEmailLookup(email: string): string {
  const key = getEncryptionKey();
  const normalized = email.trim().toLowerCase();
  return crypto.createHmac("sha256", key).update(normalized, "utf8").digest("hex");
}

/**
 * Masks an Indian phone number, preserving only the last 4 digits (e.g. `+91-XXXXXX4821`).
 */
export function maskPhone(rawPhone: string): string {
  const normalized = normalizePhoneLast10(rawPhone);
  return `+91-XXXXXX${normalized.slice(-4)}`;
}

/**
 * Masks an email address, keeping the first 1-2 characters and domain (e.g. `ar***@gmail.com`).
 */
export function maskEmail(rawEmail: string): string {
  const trimmed = rawEmail.trim();
  const atIndex = trimmed.indexOf("@");
  if (atIndex <= 0) {
    return "***";
  }
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  const visibleCount = local.length > 2 ? 2 : 1;
  return `${local.slice(0, visibleCount)}***@${domain}`;
}

/**
 * Hashes a password using Node's `crypto.scryptSync` with a random 16-byte salt.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString("hex");
  return `${salt}:${derived}`;
}

/**
 * Verifies a plaintext password against a stored `salt:hash` string using constant-time comparison.
 */
export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 2) {
    return false;
  }
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const actualBuf = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Deterministic hex SHA-256 helper.
 */
export function sha256(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}
