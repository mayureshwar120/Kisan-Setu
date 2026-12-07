import { ApiHttpError } from "@/lib/api/http";
import {
  AUTHORIZED_SOURCE_MANAGEMENT_ROLES,
  isAuthorizedSourceManagementRole,
  type AuthorizedSourceManagementRole,
} from "@/lib/api/staffGuard";
import {
  generateOtpSalt,
  generateSessionToken,
  hashSessionToken,
  normalizeEmail,
} from "@/lib/auth/crypto";
import { renderQrSvg, renderQrTerminal } from "@/lib/auth/qrcode";
import { SESSION_TTL_SECONDS } from "@/lib/auth/session";
import {
  buildTotpOtpAuthUri,
  decryptTotpSecret,
  encryptTotpSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  getAdminTotpEncryptionKey,
  hashRecoveryCode,
  TOTP_DRIFT_WINDOW,
  TOTP_PERIOD_SECONDS,
  verifyRecoveryCodeHash,
  verifyTotpCode,
} from "@/lib/auth/totp";
import type { AuthenticatedUser } from "@/types/domain";
import { drizzleAuthRepository } from "./authRepository";
import {
  RATE_LIMIT_WINDOW_MS,
  toAuthenticatedUser,
  type AuthServiceDeps,
} from "./authService";

export const ADMIN_LOGIN_IP_LIMIT = 15;
export const ADMIN_LOGIN_EMAIL_LIMIT = 8;
export const ADMIN_MAX_FAILED_ATTEMPTS = 5;
export const ADMIN_LOCKOUT_MS = 15 * 60 * 1000;

export interface AdminTotpServiceDeps extends AuthServiceDeps {
  totpEncryptionKey?: string;
}

export async function startAdminTotpEnrollment(
  input: {
    email: string;
    displayName?: string | null;
    role: AuthorizedSourceManagementRole;
    enrolledBy: string;
    allowReenroll?: boolean;
    ipAddress?: string | null;
    userAgent?: string | null;
  },
  deps: AdminTotpServiceDeps = {}
): Promise<{
  userId: string;
  email: string;
  displayName: string | null;
  role: AuthorizedSourceManagementRole;
  otpauthUri: string;
  qrSvg: string;
  qrTerminal: string;
  manualKey: string;
}> {
  const repo = deps.repo ?? drizzleAuthRepository;
  const now = (deps.now ?? (() => new Date()))();
  const encKey = getAdminTotpEncryptionKey(deps.totpEncryptionKey);

  const normalizedEmail = normalizeEmail(input.email);
  if (!normalizedEmail) {
    throw new ApiHttpError(400, "INVALID_EMAIL", "Please enter a valid administrator email address.");
  }

  if (!isAuthorizedSourceManagementRole(input.role)) {
    throw new ApiHttpError(
      400,
      "INVALID_STAFF_ROLE",
      `Role must be one of: ${AUTHORIZED_SOURCE_MANAGEMENT_ROLES.join(", ")}.`
    );
  }

  let user = await repo.findUserByEmail(normalizedEmail);
  if (!user) {
    user = await repo.createStaffUser({
      email: normalizedEmail,
      displayName: input.displayName?.trim() || null,
      role: input.role,
      now,
    });
  } else {
    const existingCred = await repo.getAdminTotpCredential(user.id);
    if (existingCred?.totpEnabled && !input.allowReenroll) {
      throw new ApiHttpError(
        409,
        "ADMIN_ALREADY_ENROLLED",
        "This administrator already has an active Google Authenticator credential."
      );
    }

    user = await repo.updateStaffUserMetadata(
      user.id,
      {
        role: input.role,
        displayName: input.displayName?.trim() || user.displayName,
        emailVerified: true,
        emailVerifiedAt: user.emailVerifiedAt ?? now,
        isActive: true,
      },
      now
    );
  }

  const secret = generateTotpSecret();
  const encryptedSecret = encryptTotpSecret({
    userId: user.id,
    secret,
    key: encKey,
  });

  await repo.upsertPendingAdminTotpCredential({
    userId: user.id,
    encryptedSecret,
    enrolledBy: input.enrolledBy,
    now,
  });

  await repo.recordAdminAuthEvent({
    userId: user.id,
    email: normalizedEmail,
    eventType: "ADMIN_ENROLL_STARTED",
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
    summary: `Pending TOTP enrollment initiated for ${input.role} by ${input.enrolledBy}`,
    now,
  });

  const otpauthUri = buildTotpOtpAuthUri({
    email: normalizedEmail,
    secret,
  });

  return {
    userId: user.id,
    email: normalizedEmail,
    displayName: user.displayName,
    role: input.role,
    otpauthUri,
    qrSvg: renderQrSvg(otpauthUri),
    qrTerminal: renderQrTerminal(otpauthUri),
    manualKey: secret,
  };
}

export async function confirmAdminTotpEnrollment(
  input: {
    userId: string;
    code: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  },
  deps: AdminTotpServiceDeps = {}
): Promise<{
  ok: true;
  userId: string;
  email: string;
  role: string;
  totpEnabled: true;
  recoveryCodes: string[];
}> {
  const repo = deps.repo ?? drizzleAuthRepository;
  const now = (deps.now ?? (() => new Date()))();
  const encKey = getAdminTotpEncryptionKey(deps.totpEncryptionKey);

  const user = await repo.findUserById(input.userId);
  if (!user || !user.email) {
    throw new ApiHttpError(404, "STAFF_USER_NOT_FOUND", "Administrator account not found.");
  }

  if (!user.isActive) {
    throw new ApiHttpError(403, "ACCOUNT_DISABLED", "This administrator account is disabled.");
  }

  if (!isAuthorizedSourceManagementRole(user.role)) {
    throw new ApiHttpError(
      403,
      "FORBIDDEN",
      "Only authorized staff roles can enroll in Admin TOTP."
    );
  }

  const cred = await repo.getAdminTotpCredential(user.id);
  if (!cred) {
    throw new ApiHttpError(
      400,
      "ENROLLMENT_NOT_INITIALIZED",
      "No pending TOTP enrollment exists for this administrator."
    );
  }

  if (cred.totpEnabled) {
    throw new ApiHttpError(
      409,
      "ADMIN_ALREADY_ENROLLED",
      "TOTP enrollment has already been confirmed for this administrator."
    );
  }

  const secret = decryptTotpSecret({
    userId: user.id,
    encryptedSecret: cred.encryptedSecret,
    key: encKey,
  });

  const verification = verifyTotpCode({
    secret,
    code: input.code,
    nowMs: now.getTime(),
    window: TOTP_DRIFT_WINDOW,
    periodSeconds: TOTP_PERIOD_SECONDS,
    lastUsedStep: null,
  });

  if (!verification.valid || verification.matchedStep === null) {
    throw new ApiHttpError(
      400,
      "TOTP_CONFIRMATION_FAILED",
      "Invalid 6-digit authenticator code. Ensure your device clock is accurate and enter the current code."
    );
  }

  const confirmed = await repo.confirmAdminTotpEnrollment({
    userId: user.id,
    matchedStep: verification.matchedStep,
    now,
  });

  if (!confirmed) {
    throw new ApiHttpError(
      409,
      "ADMIN_ALREADY_ENROLLED",
      "TOTP enrollment has already been confirmed for this administrator."
    );
  }

  const recoveryCodes = generateRecoveryCodes();
  const hashedCodes = recoveryCodes.map((code) => {
    const salt = generateOtpSalt();
    return {
      codeHash: hashRecoveryCode(code, salt),
      salt,
    };
  });
  await repo.replaceAdminRecoveryCodes(user.id, hashedCodes, now);

  await repo.upsertIdentity({
    userId: user.id,
    provider: "ADMIN_TOTP",
    providerSubject: user.email,
    verifiedEmail: user.email,
    emailVerified: true,
    metadata: { totpConfirmedAt: now.toISOString() },
    now,
  });

  await repo.recordAdminAuthEvent({
    userId: user.id,
    email: user.email,
    eventType: "ADMIN_ENROLL_CONFIRMED",
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
    summary: `TOTP enrollment confirmed and ${recoveryCodes.length} recovery codes generated`,
    now,
  });

  return {
    ok: true,
    userId: user.id,
    email: user.email,
    role: user.role,
    totpEnabled: true,
    recoveryCodes,
  };
}

export async function authenticateAdminWithTotp(
  input: {
    email: string;
    code: string;
    isRecoveryCode?: boolean;
    ipAddress: string;
    userAgent: string | null;
  },
  deps: AdminTotpServiceDeps = {}
): Promise<{
  user: AuthenticatedUser;
  rawSessionToken: string;
  sessionExpiresAt: Date;
  usedRecoveryCode: boolean;
  remainingRecoveryCodes?: number;
}> {
  const repo = deps.repo ?? drizzleAuthRepository;
  const now = (deps.now ?? (() => new Date()))();
  const encKey = getAdminTotpEncryptionKey(deps.totpEncryptionKey);

  const normalizedEmail = normalizeEmail(input.email);
  if (!normalizedEmail) {
    throw new ApiHttpError(
      400,
      "INVALID_EMAIL",
      "Please enter a valid administrator email address."
    );
  }

  // IP and Email rate limits (checked before verifying credentials)
  const ipLimit = await repo.consumeRateLimit(
    `admin:login:ip:${input.ipAddress}`,
    ADMIN_LOGIN_IP_LIMIT,
    RATE_LIMIT_WINDOW_MS,
    now
  );
  if (!ipLimit.allowed) {
    throw new ApiHttpError(
      429,
      "RATE_LIMIT_EXCEEDED",
      `Too many administrator login attempts from this network. Try again in ${ipLimit.retryAfterSeconds} seconds.`,
      { retryAfterSeconds: ipLimit.retryAfterSeconds }
    );
  }

  const emailLimit = await repo.consumeRateLimit(
    `admin:login:email:${normalizedEmail}`,
    ADMIN_LOGIN_EMAIL_LIMIT,
    RATE_LIMIT_WINDOW_MS,
    now
  );
  if (!emailLimit.allowed) {
    throw new ApiHttpError(
      429,
      "RATE_LIMIT_EXCEEDED",
      `Too many administrator login attempts for this account. Try again in ${emailLimit.retryAfterSeconds} seconds.`,
      { retryAfterSeconds: emailLimit.retryAfterSeconds }
    );
  }

  // 1. Find registered account
  const user = await repo.findUserByEmail(normalizedEmail);
  if (!user) {
    await repo.recordAdminAuthEvent({
      userId: null,
      email: normalizedEmail,
      eventType: "ADMIN_LOGIN_FAILED_UNKNOWN_EMAIL",
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      summary: "Admin login attempted with unregistered email",
      now,
    });
    throw new ApiHttpError(
      401,
      "ADMIN_AUTH_FAILED",
      "Invalid administrator email or authenticator code."
    );
  }

  // 2. Verify active status & authorized staff role
  if (!user.isActive) {
    await repo.recordAdminAuthEvent({
      userId: user.id,
      email: normalizedEmail,
      eventType: "ADMIN_LOGIN_DENIED_DISABLED",
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      summary: "Disabled administrator attempted login",
      now,
    });
    throw new ApiHttpError(
      403,
      "ACCOUNT_DISABLED",
      "This administrator account has been disabled."
    );
  }

  if (!isAuthorizedSourceManagementRole(user.role)) {
    await repo.recordAdminAuthEvent({
      userId: user.id,
      email: normalizedEmail,
      eventType: "ADMIN_LOGIN_DENIED_ROLE",
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      summary: `Non-staff account (${user.role}) attempted admin login`,
      now,
    });
    throw new ApiHttpError(
      403,
      "FORBIDDEN",
      "This account does not have authorized administrator permissions."
    );
  }

  // 3. Check TOTP enrollment & lockout status
  const cred = await repo.getAdminTotpCredential(user.id);
  if (!cred || !cred.totpEnabled) {
    await repo.recordAdminAuthEvent({
      userId: user.id,
      email: normalizedEmail,
      eventType: "ADMIN_LOGIN_DENIED_UNENROLLED",
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      summary: "Unenrolled administrator attempted admin login",
      now,
    });
    throw new ApiHttpError(
      403,
      "ADMIN_TOTP_NOT_ENROLLED",
      "Google Authenticator TOTP has not been enrolled for this administrator account."
    );
  }

  if (cred.lockedUntil && cred.lockedUntil > now) {
    const retryAfterSeconds = Math.ceil(
      (cred.lockedUntil.getTime() - now.getTime()) / 1000
    );
    throw new ApiHttpError(
      429,
      "ADMIN_ACCOUNT_LOCKED",
      `Too many incorrect authenticator attempts. Try again in ${retryAfterSeconds} seconds.`,
      { retryAfterSeconds }
    );
  }

  const trimmedCode = input.code.trim();
  let usedRecoveryCode = false;
  let remainingRecoveryCodes: number | undefined;

  if (input.isRecoveryCode) {
    const unusedCodes = await repo.listUnusedAdminRecoveryCodes(user.id);
    const matchedRecord = unusedCodes.find((rec) =>
      verifyRecoveryCodeHash(trimmedCode, rec.salt, rec.codeHash)
    );

    if (!matchedRecord) {
      const failure = await repo.recordAdminTotpFailure({
        userId: user.id,
        now,
        maxFailures: ADMIN_MAX_FAILED_ATTEMPTS,
        lockDurationMs: ADMIN_LOCKOUT_MS,
      });
      await repo.recordAdminAuthEvent({
        userId: user.id,
        email: normalizedEmail,
        eventType: "ADMIN_RECOVERY_FAILED",
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        summary: `Invalid recovery code (failed attempts: ${failure.failedAttempts})`,
        now,
      });
      if (failure.lockedUntil) {
        throw new ApiHttpError(
          429,
          "ADMIN_ACCOUNT_LOCKED",
          "Too many failed attempts. Administrator account temporarily locked for 15 minutes.",
          { retryAfterSeconds: Math.ceil(ADMIN_LOCKOUT_MS / 1000) }
        );
      }
      throw new ApiHttpError(
        401,
        "RECOVERY_CODE_INVALID",
        "Invalid or already used recovery code."
      );
    }

    const consumed = await repo.consumeAdminRecoveryCode(matchedRecord.id, now);
    if (!consumed) {
      throw new ApiHttpError(
        401,
        "RECOVERY_CODE_INVALID",
        "This recovery code has already been used."
      );
    }

    await repo.resetAdminTotpFailures(user.id, now);
    usedRecoveryCode = true;
    remainingRecoveryCodes = Math.max(0, unusedCodes.length - 1);
  } else {
    if (!/^\d{6}$/.test(trimmedCode)) {
      throw new ApiHttpError(
        400,
        "INVALID_OTP_FORMAT",
        "Please enter a valid 6-digit Google Authenticator code."
      );
    }

    const secret = decryptTotpSecret({
      userId: user.id,
      encryptedSecret: cred.encryptedSecret,
      key: encKey,
    });

    const verification = verifyTotpCode({
      secret,
      code: trimmedCode,
      nowMs: now.getTime(),
      window: TOTP_DRIFT_WINDOW,
      periodSeconds: TOTP_PERIOD_SECONDS,
      lastUsedStep: cred.lastUsedStep,
    });

    if (verification.replayed) {
      await repo.recordAdminAuthEvent({
        userId: user.id,
        email: normalizedEmail,
        eventType: "ADMIN_TOTP_REPLAY_BLOCKED",
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        summary: `Blocked replayed TOTP code for step ${verification.matchedStep}`,
        now,
      });
      throw new ApiHttpError(
        401,
        "TOTP_REPLAYED",
        "This authenticator code has already been used. Please wait for the next 30-second code."
      );
    }

    if (!verification.valid || verification.matchedStep === null) {
      const failure = await repo.recordAdminTotpFailure({
        userId: user.id,
        now,
        maxFailures: ADMIN_MAX_FAILED_ATTEMPTS,
        lockDurationMs: ADMIN_LOCKOUT_MS,
      });
      await repo.recordAdminAuthEvent({
        userId: user.id,
        email: normalizedEmail,
        eventType: "ADMIN_TOTP_INVALID",
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        summary: `Invalid or expired TOTP code (failed attempts: ${failure.failedAttempts})`,
        now,
      });
      if (failure.lockedUntil) {
        throw new ApiHttpError(
          429,
          "ADMIN_ACCOUNT_LOCKED",
          "Too many incorrect authenticator attempts. Administrator account temporarily locked for 15 minutes.",
          { retryAfterSeconds: Math.ceil(ADMIN_LOCKOUT_MS / 1000) }
        );
      }
      throw new ApiHttpError(
        401,
        "TOTP_INVALID",
        "Invalid or expired authenticator code."
      );
    }

    const stepConsumed = await repo.consumeAdminTotpStep({
      userId: user.id,
      matchedStep: verification.matchedStep,
      now,
    });
    if (!stepConsumed) {
      throw new ApiHttpError(
        401,
        "TOTP_REPLAYED",
        "This authenticator code has already been used. Please wait for the next 30-second code."
      );
    }
  }

  // 4. Create secure authenticated session
  const updatedUser = await repo.updateUser(user.id, { lastLoginAt: now }, now);
  await repo.upsertIdentity({
    userId: user.id,
    provider: "ADMIN_TOTP",
    providerSubject: normalizedEmail,
    verifiedEmail: normalizedEmail,
    emailVerified: true,
    now,
  });

  const rawSessionToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawSessionToken);
  const sessionExpiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);

  await repo.createSession({
    userId: user.id,
    tokenHash,
    authMethod: "ADMIN_TOTP",
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    expiresAt: sessionExpiresAt,
  });

  await repo.recordAdminAuthEvent({
    userId: user.id,
    email: normalizedEmail,
    eventType: usedRecoveryCode
      ? "ADMIN_LOGIN_RECOVERY_SUCCESS"
      : "ADMIN_LOGIN_SUCCESS",
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    summary: usedRecoveryCode
      ? `Admin authenticated via recovery code (${remainingRecoveryCodes} remaining)`
      : "Admin authenticated via Google Authenticator TOTP",
    now,
  });

  const identities = await repo.listIdentitiesForUser(user.id);
  return {
    user: toAuthenticatedUser(updatedUser, identities, {
      authMethod: "ADMIN_TOTP",
      totpEnabled: true,
    }),
    rawSessionToken,
    sessionExpiresAt,
    usedRecoveryCode,
    ...(remainingRecoveryCodes !== undefined ? { remainingRecoveryCodes } : {}),
  };
}
