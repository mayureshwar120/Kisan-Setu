import crypto from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 unambiguous chars (no 0/O, 1/I)

export const TOTP_ISSUER = "KisanSetu";
export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_DIGITS = 6;
export const TOTP_DRIFT_WINDOW = 1; // +/- 1 step (+/- 30s)
export const RECOVERY_CODE_COUNT = 8;

export function isAdminTotpEncryptionConfigured(
  overrideKey?: string
): boolean {
  const raw = (overrideKey ?? process.env.ADMIN_TOTP_ENCRYPTION_KEY ?? "").trim();
  return raw.length >= 32;
}

/**
 * Resolves the 32-byte AES-256-GCM encryption key from ADMIN_TOTP_ENCRYPTION_KEY.
 * Throws SECURITY_CONFIGURATION_ERROR when absent or too short so callers fail closed.
 */
export function getAdminTotpEncryptionKey(
  overrideKey?: string
): Buffer {
  const raw = (overrideKey ?? process.env.ADMIN_TOTP_ENCRYPTION_KEY ?? "").trim();
  if (!raw || raw.length < 32) {
    throw new Error(
      "SECURITY_CONFIGURATION_ERROR: ADMIN_TOTP_ENCRYPTION_KEY (64-char hex or minimum 32-char secret) must be configured."
    );
  }

  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, "hex");
  }

  const base64Candidate = Buffer.from(raw, "base64");
  if (base64Candidate.length === 32 && raw.length >= 43) {
    return base64Candidate;
  }

  return crypto.createHash("sha256").update(raw, "utf8").digest();
}

export function encodeBase32(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]!;
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31]!;
  }

  return output;
}

export function decodeBase32(base32: string): Buffer {
  const cleaned = base32.toUpperCase().replace(/[\s=-]/g, "");
  if (!cleaned || !/^[A-Z2-7]+$/.test(cleaned)) {
    throw new Error("Invalid Base32 TOTP secret.");
  }

  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) {
      throw new Error("Invalid Base32 character.");
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

/**
 * Generates a unique 160-bit (20-byte) Base32 secret compatible with Google Authenticator.
 */
export function generateTotpSecret(byteLength = 20): string {
  return encodeBase32(crypto.randomBytes(byteLength));
}

/**
 * Encrypts a TOTP secret using AES-256-GCM bound to the administrator's userId via AAD.
 */
export function encryptTotpSecret(params: {
  userId: string;
  secret: string;
  key: Buffer;
}): string {
  if (params.key.length !== 32) {
    throw new Error("TOTP encryption key must be 32 bytes.");
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", params.key, iv);
  cipher.setAAD(Buffer.from(params.userId, "utf8"));
  const encrypted = Buffer.concat([
    cipher.update(params.secret, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

/**
 * Decrypts a stored AES-256-GCM TOTP secret and verifies its AAD binding to userId.
 */
export function decryptTotpSecret(params: {
  userId: string;
  encryptedSecret: string;
  key: Buffer;
}): string {
  if (params.key.length !== 32) {
    throw new Error("TOTP encryption key must be 32 bytes.");
  }
  const parts = params.encryptedSecret.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Unsupported encrypted TOTP secret format.");
  }
  const [, ivB64, tagB64, dataB64] = parts;
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error("Malformed encrypted TOTP secret payload.");
  }

  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  const data = Buffer.from(dataB64, "base64url");

  const decipher = crypto.createDecipheriv("aes-256-gcm", params.key, iv);
  decipher.setAAD(Buffer.from(params.userId, "utf8"));
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString("utf8");
}

export function buildTotpOtpAuthUri(params: {
  email: string;
  secret: string;
  issuer?: string;
  periodSeconds?: number;
  digits?: number;
}): string {
  const issuer = params.issuer ?? TOTP_ISSUER;
  const period = params.periodSeconds ?? TOTP_PERIOD_SECONDS;
  const digits = params.digits ?? TOTP_DIGITS;
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(params.email)}`;
  const qs = new URLSearchParams({
    secret: params.secret,
    issuer,
    algorithm: "SHA1",
    digits: String(digits),
    period: String(period),
  });
  return `otpauth://totp/${label}?${qs.toString()}`;
}

export function getTotpStep(
  timestampMs: number,
  periodSeconds = TOTP_PERIOD_SECONDS
): number {
  return Math.floor(timestampMs / 1000 / periodSeconds);
}

export function generateTotpCodeForStep(
  base32Secret: string,
  step: number,
  digits = TOTP_DIGITS
): string {
  const secretBytes = decodeBase32(base32Secret);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(step), 0);

  const hmac = crypto.createHmac("sha1", secretBytes).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const binaryCode =
    ((hmac[offset]! & 0x7f) << 24) |
    ((hmac[offset + 1]! & 0xff) << 16) |
    ((hmac[offset + 2]! & 0xff) << 8) |
    (hmac[offset + 3]! & 0xff);

  const mod = 10 ** digits;
  return String(binaryCode % mod).padStart(digits, "0");
}

export function generateTotpCode(
  base32Secret: string,
  timestampMs = Date.now(),
  periodSeconds = TOTP_PERIOD_SECONDS,
  digits = TOTP_DIGITS
): string {
  const step = getTotpStep(timestampMs, periodSeconds);
  return generateTotpCodeForStep(base32Secret, step, digits);
}

export interface TotpVerificationResult {
  valid: boolean;
  matchedStep: number | null;
  replayed: boolean;
}

/**
 * Verifies a 6-digit TOTP code with +/- window clock-drift tolerance and strict
 * RFC 6238 replay protection using lastUsedStep.
 */
export function verifyTotpCode(params: {
  secret: string;
  code: string;
  nowMs?: number;
  window?: number;
  periodSeconds?: number;
  digits?: number;
  lastUsedStep?: number | null;
}): TotpVerificationResult {
  const trimmed = params.code.trim();
  const digits = params.digits ?? TOTP_DIGITS;
  if (!new RegExp(`^\\d{${digits}}$`).test(trimmed)) {
    return { valid: false, matchedStep: null, replayed: false };
  }

  const nowMs = params.nowMs ?? Date.now();
  const period = params.periodSeconds ?? TOTP_PERIOD_SECONDS;
  const window = params.window ?? TOTP_DRIFT_WINDOW;
  const currentStep = getTotpStep(nowMs, period);
  const candidateBuf = Buffer.from(trimmed, "utf8");

  let matchedStep: number | null = null;
  for (let delta = -window; delta <= window; delta += 1) {
    const step = currentStep + delta;
    if (step < 0) continue;
    const expected = generateTotpCodeForStep(params.secret, step, digits);
    const expectedBuf = Buffer.from(expected, "utf8");
    if (
      candidateBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(candidateBuf, expectedBuf)
    ) {
      if (matchedStep === null) {
        matchedStep = step;
      }
    }
  }

  if (matchedStep === null) {
    return { valid: false, matchedStep: null, replayed: false };
  }

  if (
    typeof params.lastUsedStep === "number" &&
    matchedStep <= params.lastUsedStep
  ) {
    return { valid: false, matchedStep, replayed: true };
  }

  return { valid: true, matchedStep, replayed: false };
}

export function normalizeRecoveryCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    let raw = "";
    for (let j = 0; j < 10; j += 1) {
      raw += RECOVERY_ALPHABET[crypto.randomInt(0, RECOVERY_ALPHABET.length)]!;
    }
    codes.push(`${raw.slice(0, 5)}-${raw.slice(5, 10)}`);
  }
  return codes;
}

export function hashRecoveryCode(code: string, salt: string): string {
  const normalized = normalizeRecoveryCode(code);
  return crypto
    .createHmac("sha256", salt)
    .update(normalized, "utf8")
    .digest("hex");
}

export function verifyRecoveryCodeHash(
  candidateCode: string,
  salt: string,
  expectedHash: string
): boolean {
  const normalized = normalizeRecoveryCode(candidateCode);
  if (normalized.length < 8) return false;
  const candidateHash = hashRecoveryCode(normalized, salt);
  const a = Buffer.from(candidateHash, "hex");
  const b = Buffer.from(expectedHash, "hex");
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}
