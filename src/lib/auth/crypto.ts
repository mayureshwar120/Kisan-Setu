import crypto from "node:crypto";
import { SUPPORTED_COUNTRY_CODES } from "./constants";

export { SUPPORTED_COUNTRY_CODES };

type GlobalWithDevSecret = typeof globalThis & {
  __kisansetuDevAuthSecret?: string;
};

export function getAuthSessionSecret(
  nodeEnv: string = process.env.NODE_ENV ?? "development"
): string {
  const configured = process.env.AUTH_SESSION_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return configured;
  }
  if (nodeEnv === "production") {
    throw new Error(
      "SECURITY_CONFIGURATION_ERROR: AUTH_SESSION_SECRET (minimum 32 characters) must be configured in production."
    );
  }
  const g = globalThis as GlobalWithDevSecret;
  if (!g.__kisansetuDevAuthSecret) {
    g.__kisansetuDevAuthSecret = crypto.randomBytes(32).toString("hex");
  }
  return g.__kisansetuDevAuthSecret;
}

export function generateNumericOtp(digits = 6): string {
  const min = 10 ** (digits - 1);
  const max = 10 ** digits;
  return String(crypto.randomInt(min, max));
}

export function generateOtpSalt(): string {
  return crypto.randomBytes(16).toString("hex");
}

export function hashOtpCode(params: {
  channel: "EMAIL" | "SMS";
  target: string;
  salt: string;
  code: string;
  secret: string;
}): string {
  return crypto
    .createHmac("sha256", params.secret)
    .update(`${params.channel}:${params.target}:${params.salt}:${params.code}`)
    .digest("hex");
}

export function verifyOtpHash(params: {
  channel: "EMAIL" | "SMS";
  target: string;
  salt: string;
  code: string;
  expectedHash: string;
  secret: string;
}): boolean {
  const candidate = hashOtpCode({
    channel: params.channel,
    target: params.target,
    salt: params.salt,
    code: params.code,
    secret: params.secret,
  });

  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(params.expectedHash, "hex");
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function signPayloadToken(
  payload: Record<string, unknown>,
  secret: string
): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

export function verifySignedPayloadToken<T extends Record<string, unknown>>(
  token: string,
  secret: string
): T | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(body)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as T;
    return parsed;
  } catch {
    return null;
  }
}

export function normalizeEmail(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.length > 254) return null;
  // Standard strict-enough email pattern without ReDoS risk
  const emailRegex = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
  if (!emailRegex.test(trimmed)) return null;
  return trimmed;
}

export function normalizePhoneE164(
  rawPhone: string,
  countryCode = "+91"
): string | null {
  const cc = countryCode.trim();
  const entry = SUPPORTED_COUNTRY_CODES.find((c) => c.code === cc);
  if (!entry) return null;

  let digits = rawPhone.replace(/[\s\-()]/g, "");
  if (digits.startsWith("+")) {
    if (!digits.startsWith(cc)) return null;
    digits = digits.slice(cc.length);
  } else if (cc === "+91" && digits.startsWith("91") && digits.length === 12) {
    digits = digits.slice(2);
  } else if (cc === "+91" && digits.startsWith("0") && digits.length === 11) {
    digits = digits.slice(1);
  }

  if (!/^\d+$/.test(digits)) return null;
  if (digits.length < entry.minDigits || digits.length > entry.maxDigits) {
    return null;
  }
  if (cc === "+91" && !/^[6-9]\d{9}$/.test(digits)) {
    return null;
  }

  return `${cc}${digits}`;
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "••••";
  if (local.length <= 2) {
    return `${local[0] ?? "•"}•••@${domain}`;
  }
  return `${local[0]}••••${local[local.length - 1]}@${domain}`;
}

export function maskPhoneE164(phoneE164: string): string {
  const last4 = phoneE164.slice(-4);
  if (phoneE164.startsWith("+91")) {
    return `+91 ••••••${last4}`;
  }
  const match = phoneE164.match(/^(\+\d{1,3})/);
  const prefix = match?.[1] ?? "+";
  return `${prefix} •••••${last4}`;
}

export function sanitizeRedirectPath(
  candidate: string | null | undefined,
  fallback = "/me"
): string {
  if (!candidate) return fallback;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;
  if (trimmed.includes("://")) return fallback;
  return trimmed;
}
