import { ApiHttpError } from "@/lib/api/http";
import {
  generateNumericOtp,
  generateOtpSalt,
  generateSessionToken,
  getAuthSessionSecret,
  hashOtpCode,
  hashSessionToken,
  maskEmail,
  maskPhoneE164,
  normalizeEmail,
  normalizePhoneE164,
  verifyOtpHash,
} from "@/lib/auth/crypto";
import {
  EmailDeliveryError,
  EmailProviderNotConfiguredError,
  getEmailOtpProvider,
  resolveEmailProviderStatus,
  type EmailOtpProvider,
} from "@/lib/auth/providers/email";
import {
  isGoogleOAuthConfigured,
  type GoogleIdentityProfile,
} from "@/lib/auth/providers/google";
import {
  getSmsOtpProvider,
  resolveSmsProviderStatus,
  SmsDeliveryError,
  SmsProviderNotConfiguredError,
  type SmsOtpProvider,
} from "@/lib/auth/providers/sms";
import { SESSION_TTL_SECONDS } from "@/lib/auth/session";
import { isAdminTotpEncryptionConfigured } from "@/lib/auth/totp";
import type {
  AuthenticatedUser,
  AuthProvidersStatus,
  AuthProviderType,
} from "@/types/domain";
import {
  drizzleAuthRepository,
  type AuthIdentityRecord,
  type AuthRepository,
  type UserRecord,
} from "./authRepository";

export const OTP_EXPIRY_MINUTES = 5;
export const OTP_EXPIRY_MS = OTP_EXPIRY_MINUTES * 60 * 1000;
export const OTP_RESEND_COOLDOWN_SECONDS = 45;
export const OTP_RESEND_COOLDOWN_MS = OTP_RESEND_COOLDOWN_SECONDS * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_SEND_TARGET_LIMIT = 5;
export const OTP_SEND_IP_LIMIT = 10;
export const OTP_VERIFY_IP_LIMIT = 20;
export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export interface AuthServiceDeps {
  repo?: AuthRepository;
  smsProvider?: SmsOtpProvider;
  emailProvider?: EmailOtpProvider;
  nodeEnv?: string;
  now?: () => Date;
  sessionSecret?: string;
}

export function toAuthenticatedUser(
  user: UserRecord,
  identities: AuthIdentityRecord[],
  extra?: { authMethod?: AuthProviderType; totpEnabled?: boolean }
): AuthenticatedUser {
  return {
    id: user.id,
    displayName: user.displayName,
    email: user.email,
    emailMasked: user.email ? maskEmail(user.email) : null,
    emailVerified: user.emailVerified,
    phoneE164: user.phoneE164,
    phoneMasked: user.phoneE164 ? maskPhoneE164(user.phoneE164) : null,
    phoneVerified: user.phoneVerified,
    avatarUrl: user.avatarUrl,
    // Ordinary signup/login defaults users.role to FARMER in DB; provisioned staff retain their DB role.
    role: (user.role as AuthenticatedUser["role"]) || "FARMER",
    ...(extra?.authMethod ? { authMethod: extra.authMethod } : {}),
    ...(typeof extra?.totpEnabled === "boolean"
      ? { totpEnabled: extra.totpEnabled }
      : {}),
    connectedProviders: identities.map((i) => i.provider),
    identities: identities.map((i) => ({
      provider: i.provider,
      maskedIdentifier:
        i.provider === "MOBILE_OTP"
          ? maskPhoneE164(i.verifiedPhoneE164 ?? i.providerSubject)
          : maskEmail(i.verifiedEmail ?? i.providerSubject),
      verified:
        i.provider === "MOBILE_OTP" ? i.phoneVerified : i.emailVerified,
      linkedAt: i.createdAt.toISOString(),
    })),
  };
}

export function getAuthProvidersStatus(
  nodeEnv: string = process.env.NODE_ENV ?? "development"
): AuthProvidersStatus {
  const email = resolveEmailProviderStatus(nodeEnv);
  const sms = resolveSmsProviderStatus(nodeEnv);
  const databaseConfigured = Boolean(process.env.DATABASE_URL?.trim());
  const sessionSecretConfigured =
    nodeEnv !== "production" ||
    Boolean(
      process.env.AUTH_SESSION_SECRET?.trim() &&
        process.env.AUTH_SESSION_SECRET.trim().length >= 32
    );
  return {
    googleConfigured: isGoogleOAuthConfigured(),
    emailConfigured: email.configured,
    emailDeliveryMode: email.deliveryMode,
    smsConfigured: sms.configured,
    smsProviderName: sms.providerName,
    smsDeliveryMode: sms.deliveryMode,
    databaseConfigured,
    sessionSecretConfigured,
    adminTotpConfigured: isAdminTotpEncryptionConfigured(),
  };
}

export async function requestOtpChallenge(
  input: {
    channel: "EMAIL" | "SMS";
    purpose?: "LOGIN" | "LINK_EMAIL" | "LINK_MOBILE";
    email?: string;
    phone?: string;
    countryCode?: string;
    ipAddress: string;
    actorUserId?: string;
  },
  deps: AuthServiceDeps = {}
): Promise<{
  ok: true;
  channel: "EMAIL" | "SMS";
  purpose: "LOGIN" | "LINK_EMAIL" | "LINK_MOBILE";
  maskedTarget: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  deliveryMode: "LIVE" | "DEV_MOCK";
  provider: string;
  devMockOtp?: string;
}> {
  const repo = deps.repo ?? drizzleAuthRepository;
  const nodeEnv = deps.nodeEnv ?? process.env.NODE_ENV ?? "development";
  const now = (deps.now ?? (() => new Date()))();
  const secret = deps.sessionSecret ?? getAuthSessionSecret(nodeEnv);
  const purpose = input.purpose ?? "LOGIN";

  if (purpose === "LINK_EMAIL" && input.channel !== "EMAIL") {
    throw new ApiHttpError(
      400,
      "VALIDATION_ERROR",
      "LINK_EMAIL requires channel EMAIL."
    );
  }
  if (purpose === "LINK_MOBILE" && input.channel !== "SMS") {
    throw new ApiHttpError(
      400,
      "VALIDATION_ERROR",
      "LINK_MOBILE requires channel SMS."
    );
  }
  if (purpose !== "LOGIN" && !input.actorUserId) {
    throw new ApiHttpError(
      401,
      "UNAUTHENTICATED",
      "Sign in before linking an additional contact method."
    );
  }

  let normalizedTarget: string | null = null;
  let maskedTarget = "";

  if (input.channel === "EMAIL") {
    normalizedTarget = normalizeEmail(input.email ?? "");
    if (!normalizedTarget) {
      throw new ApiHttpError(
        400,
        "INVALID_EMAIL",
        "Please enter a valid email address."
      );
    }
    maskedTarget = maskEmail(normalizedTarget);

    if (purpose === "LINK_EMAIL" && input.actorUserId) {
      const existingByEmail = await repo.findUserByVerifiedEmail(normalizedTarget);
      if (existingByEmail && existingByEmail.id !== input.actorUserId) {
        throw new ApiHttpError(
          409,
          "EMAIL_ALREADY_LINKED",
          "This email address is already linked to another account."
        );
      }
    }
  } else {
    normalizedTarget = normalizePhoneE164(
      input.phone ?? "",
      input.countryCode ?? "+91"
    );
    if (!normalizedTarget) {
      throw new ApiHttpError(
        400,
        "INVALID_MOBILE_NUMBER",
        "Please enter a valid 10-digit Indian mobile number (+91) or valid number for the selected country code."
      );
    }
    maskedTarget = maskPhoneE164(normalizedTarget);

    if (purpose === "LINK_MOBILE" && input.actorUserId) {
      const existingByPhone = await repo.findUserByVerifiedPhone(normalizedTarget);
      if (existingByPhone && existingByPhone.id !== input.actorUserId) {
        throw new ApiHttpError(
          409,
          "PHONE_ALREADY_LINKED",
          "This mobile number is already linked to another account."
        );
      }
    }
  }

  // Enforce resend cooldown before consuming rate limit tokens
  const existingActive = await repo.getLatestActiveOtpChallenge({
    channel: input.channel,
    purpose,
    target: normalizedTarget,
  });

  if (existingActive && existingActive.resendAvailableAt > now) {
    const retryAfterSeconds = Math.ceil(
      (existingActive.resendAvailableAt.getTime() - now.getTime()) / 1000
    );
    throw new ApiHttpError(
      429,
      "OTP_RESEND_COOLDOWN",
      `Please wait ${retryAfterSeconds} seconds before requesting another OTP.`,
      { retryAfterSeconds }
    );
  }

  // Rate limiting by target and IP
  const targetLimit = await repo.consumeRateLimit(
    `otp:send:${input.channel}:${normalizedTarget}`,
    OTP_SEND_TARGET_LIMIT,
    RATE_LIMIT_WINDOW_MS,
    now
  );
  if (!targetLimit.allowed) {
    throw new ApiHttpError(
      429,
      "RATE_LIMIT_EXCEEDED",
      `Too many OTP requests for this ${input.channel === "EMAIL" ? "email" : "mobile number"}. Try again in ${targetLimit.retryAfterSeconds} seconds.`,
      { retryAfterSeconds: targetLimit.retryAfterSeconds }
    );
  }

  const ipLimit = await repo.consumeRateLimit(
    `otp:send:ip:${input.ipAddress}`,
    OTP_SEND_IP_LIMIT,
    RATE_LIMIT_WINDOW_MS,
    now
  );
  if (!ipLimit.allowed) {
    throw new ApiHttpError(
      429,
      "RATE_LIMIT_EXCEEDED",
      `Too many OTP requests from this network. Try again in ${ipLimit.retryAfterSeconds} seconds.`,
      { retryAfterSeconds: ipLimit.retryAfterSeconds }
    );
  }

  // Generate OTP and hash securely before storing
  const otp = generateNumericOtp(6);
  const salt = generateOtpSalt();
  const codeHash = hashOtpCode({
    channel: input.channel,
    target: normalizedTarget,
    salt,
    code: otp,
    secret,
  });

  // Invalidate any previous active OTPs for this target
  await repo.invalidateActiveOtpChallenges({
    channel: input.channel,
    purpose,
    target: normalizedTarget,
    now,
  });

  const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);
  const resendAvailableAt = new Date(now.getTime() + OTP_RESEND_COOLDOWN_MS);

  await repo.createOtpChallenge({
    channel: input.channel,
    purpose,
    target: normalizedTarget,
    userId: input.actorUserId ?? null,
    codeHash,
    salt,
    maxAttempts: OTP_MAX_ATTEMPTS,
    requestIp: input.ipAddress,
    expiresAt,
    resendAvailableAt,
  });

  try {
    if (input.channel === "SMS") {
      const smsProvider = deps.smsProvider ?? getSmsOtpProvider(nodeEnv);
      const sendRes = await smsProvider.sendOtp({
        phoneE164: normalizedTarget,
        otp,
        expiryMinutes: OTP_EXPIRY_MINUTES,
      });

      return {
        ok: true,
        channel: "SMS",
        purpose,
        maskedTarget,
        expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
        resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        deliveryMode: sendRes.mode,
        provider: sendRes.provider,
        ...(nodeEnv === "development" && sendRes.mode === "DEV_MOCK"
          ? { devMockOtp: otp }
          : {}),
      };
    }

    const emailProvider = deps.emailProvider ?? getEmailOtpProvider(nodeEnv);
    const sendRes = await emailProvider.sendOtp({
      email: normalizedTarget,
      otp,
      expiryMinutes: OTP_EXPIRY_MINUTES,
    });

    return {
      ok: true,
      channel: "EMAIL",
      purpose,
      maskedTarget,
      expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
      resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      deliveryMode: sendRes.mode,
      provider: sendRes.provider,
      ...(nodeEnv === "development" && sendRes.mode === "DEV_MOCK"
        ? { devMockOtp: otp }
        : {}),
    };
  } catch (err) {
    if (
      err instanceof SmsProviderNotConfiguredError ||
      err instanceof EmailProviderNotConfiguredError
    ) {
      throw new ApiHttpError(503, err.code, err.message);
    }
    if (err instanceof SmsDeliveryError || err instanceof EmailDeliveryError) {
      throw new ApiHttpError(502, err.code, err.message);
    }
    throw err;
  }
}

export async function verifyOtpAndAuthenticate(
  input: {
    channel: "EMAIL" | "SMS";
    purpose?: "LOGIN" | "LINK_EMAIL" | "LINK_MOBILE";
    email?: string;
    phone?: string;
    countryCode?: string;
    otp: string;
    ipAddress: string;
    userAgent: string | null;
    actorUserId?: string;
  },
  deps: AuthServiceDeps = {}
): Promise<{
  user: AuthenticatedUser;
  rawSessionToken?: string;
  sessionExpiresAt?: Date;
  linked: boolean;
}> {
  const repo = deps.repo ?? drizzleAuthRepository;
  const nodeEnv = deps.nodeEnv ?? process.env.NODE_ENV ?? "development";
  const now = (deps.now ?? (() => new Date()))();
  const secret = deps.sessionSecret ?? getAuthSessionSecret(nodeEnv);
  const purpose = input.purpose ?? "LOGIN";

  if (purpose !== "LOGIN" && !input.actorUserId) {
    throw new ApiHttpError(
      401,
      "UNAUTHENTICATED",
      "Sign in before linking an additional contact method."
    );
  }

  const ipLimit = await repo.consumeRateLimit(
    `otp:verify:ip:${input.ipAddress}`,
    OTP_VERIFY_IP_LIMIT,
    RATE_LIMIT_WINDOW_MS,
    now
  );
  if (!ipLimit.allowed) {
    throw new ApiHttpError(
      429,
      "RATE_LIMIT_EXCEEDED",
      `Too many verification attempts. Please try again in ${ipLimit.retryAfterSeconds} seconds.`,
      { retryAfterSeconds: ipLimit.retryAfterSeconds }
    );
  }

  const trimmedOtp = input.otp.trim();
  if (!/^\d{6}$/.test(trimmedOtp)) {
    throw new ApiHttpError(
      400,
      "INVALID_OTP_FORMAT",
      "Please enter a valid 6-digit verification code."
    );
  }

  const normalizedTarget =
    input.channel === "EMAIL"
      ? normalizeEmail(input.email ?? "")
      : normalizePhoneE164(input.phone ?? "", input.countryCode ?? "+91");

  if (!normalizedTarget) {
    throw new ApiHttpError(
      400,
      input.channel === "EMAIL" ? "INVALID_EMAIL" : "INVALID_MOBILE_NUMBER",
      input.channel === "EMAIL"
        ? "Please enter a valid email address."
        : "Please enter a valid mobile number."
    );
  }

  const challenge = await repo.getLatestActiveOtpChallenge({
    channel: input.channel,
    purpose,
    target: normalizedTarget,
  });

  if (!challenge) {
    throw new ApiHttpError(
      400,
      "OTP_INVALID_OR_EXPIRED",
      "No active verification code found. Please request a new code."
    );
  }

  if (purpose !== "LOGIN" && challenge.userId !== input.actorUserId) {
    throw new ApiHttpError(
      403,
      "FORBIDDEN",
      "This verification code belongs to a different account."
    );
  }

  if (challenge.expiresAt <= now) {
    await repo.invalidateActiveOtpChallenges({
      channel: input.channel,
      purpose,
      target: normalizedTarget,
      now,
    });
    throw new ApiHttpError(
      400,
      "OTP_EXPIRED",
      "This verification code has expired. Please request a new one."
    );
  }

  if (challenge.attempts >= challenge.maxAttempts) {
    await repo.invalidateActiveOtpChallenges({
      channel: input.channel,
      purpose,
      target: normalizedTarget,
      now,
    });
    throw new ApiHttpError(
      429,
      "OTP_MAX_ATTEMPTS",
      "Maximum verification attempts reached. Please request a new code."
    );
  }

  const matches = verifyOtpHash({
    channel: input.channel,
    target: normalizedTarget,
    salt: challenge.salt,
    code: trimmedOtp,
    expectedHash: challenge.codeHash,
    secret,
  });

  if (!matches) {
    const updated = await repo.incrementOtpAttempts(challenge.id, now);
    const attemptsRemaining = Math.max(
      0,
      (updated?.maxAttempts ?? challenge.maxAttempts) -
        (updated?.attempts ?? challenge.attempts + 1)
    );
    if (attemptsRemaining === 0) {
      throw new ApiHttpError(
        429,
        "OTP_MAX_ATTEMPTS",
        "Maximum verification attempts reached. Please request a new code.",
        { attemptsRemaining: 0 }
      );
    }
    throw new ApiHttpError(
      400,
      "OTP_INCORRECT",
      `Incorrect verification code. ${attemptsRemaining} attempt${attemptsRemaining === 1 ? "" : "s"} remaining.`,
      { attemptsRemaining }
    );
  }

  const consumed = await repo.consumeOtpChallenge(challenge.id, now);
  if (!consumed) {
    throw new ApiHttpError(
      400,
      "OTP_INVALID_OR_EXPIRED",
      "This verification code has already been used or expired. Please request a new one."
    );
  }

  // Linking flows for already signed-in users
  if (purpose === "LINK_EMAIL" && input.actorUserId) {
    const conflictByEmail = await repo.findUserByVerifiedEmail(normalizedTarget);
    const conflictIdentity = await repo.findIdentity(
      "EMAIL_OTP",
      normalizedTarget
    );
    if (
      (conflictByEmail && conflictByEmail.id !== input.actorUserId) ||
      (conflictIdentity && conflictIdentity.userId !== input.actorUserId)
    ) {
      throw new ApiHttpError(
        409,
        "EMAIL_ALREADY_LINKED",
        "This email address is already linked to another account."
      );
    }

    const updatedUser = await repo.updateUser(
      input.actorUserId,
      {
        email: normalizedTarget,
        emailVerified: true,
        emailVerifiedAt: now,
      },
      now
    );

    await repo.upsertIdentity({
      userId: input.actorUserId,
      provider: "EMAIL_OTP",
      providerSubject: normalizedTarget,
      verifiedEmail: normalizedTarget,
      emailVerified: true,
      now,
    });

    const identities = await repo.listIdentitiesForUser(input.actorUserId);
    return {
      user: toAuthenticatedUser(updatedUser, identities),
      linked: true,
    };
  }

  if (purpose === "LINK_MOBILE" && input.actorUserId) {
    const conflictByPhone = await repo.findUserByVerifiedPhone(normalizedTarget);
    const conflictIdentity = await repo.findIdentity(
      "MOBILE_OTP",
      normalizedTarget
    );
    if (
      (conflictByPhone && conflictByPhone.id !== input.actorUserId) ||
      (conflictIdentity && conflictIdentity.userId !== input.actorUserId)
    ) {
      throw new ApiHttpError(
        409,
        "PHONE_ALREADY_LINKED",
        "This mobile number is already linked to another account."
      );
    }

    const updatedUser = await repo.updateUser(
      input.actorUserId,
      {
        phoneE164: normalizedTarget,
        phoneVerified: true,
        phoneVerifiedAt: now,
      },
      now
    );

    await repo.upsertIdentity({
      userId: input.actorUserId,
      provider: "MOBILE_OTP",
      providerSubject: normalizedTarget,
      verifiedPhoneE164: normalizedTarget,
      phoneVerified: true,
      now,
    });

    const identities = await repo.listIdentitiesForUser(input.actorUserId);
    return {
      user: toAuthenticatedUser(updatedUser, identities),
      linked: true,
    };
  }

  // Login / Sign-up flow with safe identity linking
  const provider: AuthProviderType =
    input.channel === "EMAIL" ? "EMAIL_OTP" : "MOBILE_OTP";

  let user: UserRecord | null = null;
  const existingIdentity = await repo.findIdentity(provider, normalizedTarget);

  if (existingIdentity) {
    user = await repo.findUserById(existingIdentity.userId);
  } else if (input.channel === "EMAIL") {
    // Safe linking: only match an existing account if that account's email is verified
    user = await repo.findUserByVerifiedEmail(normalizedTarget);
  } else {
    user = await repo.findUserByVerifiedPhone(normalizedTarget);
  }

  if (!user) {
    user = await repo.createUser({
      email: input.channel === "EMAIL" ? normalizedTarget : null,
      emailVerified: input.channel === "EMAIL",
      phoneE164: input.channel === "SMS" ? normalizedTarget : null,
      phoneVerified: input.channel === "SMS",
      now,
    });
  } else {
    user = await repo.updateUser(
      user.id,
      {
        lastLoginAt: now,
        ...(input.channel === "EMAIL" && !user.emailVerified
          ? {
              email: normalizedTarget,
              emailVerified: true,
              emailVerifiedAt: now,
            }
          : {}),
        ...(input.channel === "SMS" && !user.phoneVerified
          ? {
              phoneE164: normalizedTarget,
              phoneVerified: true,
              phoneVerifiedAt: now,
            }
          : {}),
      },
      now
    );
  }

  await repo.upsertIdentity({
    userId: user.id,
    provider,
    providerSubject: normalizedTarget,
    verifiedEmail: input.channel === "EMAIL" ? normalizedTarget : null,
    verifiedPhoneE164: input.channel === "SMS" ? normalizedTarget : null,
    emailVerified: input.channel === "EMAIL",
    phoneVerified: input.channel === "SMS",
    now,
  });

  const rawSessionToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawSessionToken);
  const sessionExpiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);

  await repo.createSession({
    userId: user.id,
    tokenHash,
    authMethod: provider,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    expiresAt: sessionExpiresAt,
  });

  const identities = await repo.listIdentitiesForUser(user.id);
  return {
    user: toAuthenticatedUser(user, identities),
    rawSessionToken,
    sessionExpiresAt,
    linked: false,
  };
}

export async function authenticateWithGoogleProfile(
  input: {
    profile: GoogleIdentityProfile;
    mode: "login" | "link";
    linkUserId?: string;
    ipAddress: string;
    userAgent: string | null;
  },
  deps: AuthServiceDeps = {}
): Promise<{
  user: AuthenticatedUser;
  rawSessionToken?: string;
  sessionExpiresAt?: Date;
}> {
  const repo = deps.repo ?? drizzleAuthRepository;
  const now = (deps.now ?? (() => new Date()))();
  const normalizedEmail = normalizeEmail(input.profile.email);

  if (!normalizedEmail) {
    throw new ApiHttpError(
      400,
      "INVALID_GOOGLE_PROFILE",
      "Google account did not return a valid email address."
    );
  }

  // Require verified email before linking or trusting email identity
  if (!input.profile.emailVerified) {
    throw new ApiHttpError(
      403,
      "UNVERIFIED_GOOGLE_EMAIL",
      "Your Google email address must be verified before signing in or linking accounts."
    );
  }

  if (input.mode === "link") {
    if (!input.linkUserId) {
      throw new ApiHttpError(401, "UNAUTHENTICATED", "Sign in before linking Google.");
    }
    const currentUser = await repo.findUserById(input.linkUserId);
    if (!currentUser) {
      throw new ApiHttpError(401, "UNAUTHENTICATED", "User session not found.");
    }

    const existingGoogle = await repo.findIdentity("GOOGLE", input.profile.sub);
    if (existingGoogle && existingGoogle.userId !== currentUser.id) {
      throw new ApiHttpError(
        409,
        "GOOGLE_ALREADY_LINKED",
        "This Google account is already linked to another KisanSetu account."
      );
    }

    const conflictByEmail = await repo.findUserByVerifiedEmail(normalizedEmail);
    if (conflictByEmail && conflictByEmail.id !== currentUser.id) {
      throw new ApiHttpError(
        409,
        "EMAIL_ALREADY_LINKED",
        "The email on this Google account is already linked to another KisanSetu account."
      );
    }

    const updatedUser = await repo.updateUser(
      currentUser.id,
      {
        displayName: currentUser.displayName ?? input.profile.name,
        avatarUrl: currentUser.avatarUrl ?? input.profile.picture,
        ...(!currentUser.email
          ? {
              email: normalizedEmail,
              emailVerified: true,
              emailVerifiedAt: now,
            }
          : {}),
      },
      now
    );

    await repo.upsertIdentity({
      userId: currentUser.id,
      provider: "GOOGLE",
      providerSubject: input.profile.sub,
      verifiedEmail: normalizedEmail,
      emailVerified: true,
      metadata: {
        name: input.profile.name,
        picture: input.profile.picture,
      },
      now,
    });

    const identities = await repo.listIdentitiesForUser(currentUser.id);
    return {
      user: toAuthenticatedUser(updatedUser, identities),
    };
  }

  // Login / Sign-up flow
  let user: UserRecord | null = null;
  const existingGoogle = await repo.findIdentity("GOOGLE", input.profile.sub);
  if (existingGoogle) {
    user = await repo.findUserById(existingGoogle.userId);
  } else {
    // Safe linking: only match an existing account if that account's email is verified
    user = await repo.findUserByVerifiedEmail(normalizedEmail);
  }

  if (!user) {
    user = await repo.createUser({
      displayName: input.profile.name,
      email: normalizedEmail,
      emailVerified: true,
      avatarUrl: input.profile.picture,
      now,
    });
  } else {
    user = await repo.updateUser(
      user.id,
      {
        displayName: user.displayName ?? input.profile.name,
        avatarUrl: user.avatarUrl ?? input.profile.picture,
        lastLoginAt: now,
      },
      now
    );
  }

  await repo.upsertIdentity({
    userId: user.id,
    provider: "GOOGLE",
    providerSubject: input.profile.sub,
    verifiedEmail: normalizedEmail,
    emailVerified: true,
    metadata: {
      name: input.profile.name,
      picture: input.profile.picture,
    },
    now,
  });

  const rawSessionToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawSessionToken);
  const sessionExpiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);

  await repo.createSession({
    userId: user.id,
    tokenHash,
    authMethod: "GOOGLE",
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    expiresAt: sessionExpiresAt,
  });

  const identities = await repo.listIdentitiesForUser(user.id);
  return {
    user: toAuthenticatedUser(user, identities),
    rawSessionToken,
    sessionExpiresAt,
  };
}

export async function getAuthenticatedSessionFromToken(
  rawSessionToken: string | null,
  deps: AuthServiceDeps = {}
): Promise<{ user: AuthenticatedUser; authMethod: AuthProviderType } | null> {
  if (!rawSessionToken) return null;
  const repo = deps.repo ?? drizzleAuthRepository;
  const now = (deps.now ?? (() => new Date()))();
  const tokenHash = hashSessionToken(rawSessionToken);
  const found = await repo.findValidSessionByTokenHash(tokenHash, now);
  if (!found) return null;

  const [identities, totpCred] = await Promise.all([
    repo.listIdentitiesForUser(found.user.id),
    repo.getAdminTotpCredential(found.user.id),
  ]);
  const user = toAuthenticatedUser(found.user, identities, {
    authMethod: found.session.authMethod,
    totpEnabled: Boolean(totpCred?.totpEnabled),
  });
  return { user, authMethod: found.session.authMethod };
}

export async function getAuthenticatedUserFromToken(
  rawSessionToken: string | null,
  deps: AuthServiceDeps = {}
): Promise<AuthenticatedUser | null> {
  const session = await getAuthenticatedSessionFromToken(rawSessionToken, deps);
  return session?.user ?? null;
}

export async function logoutSessionByToken(
  rawSessionToken: string | null,
  deps: AuthServiceDeps = {}
): Promise<void> {
  if (!rawSessionToken) return;
  const repo = deps.repo ?? drizzleAuthRepository;
  const now = (deps.now ?? (() => new Date()))();
  const tokenHash = hashSessionToken(rawSessionToken);
  await repo.revokeSessionByTokenHash(tokenHash, now);
}
