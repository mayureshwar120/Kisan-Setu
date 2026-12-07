import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ApiHttpError,
  handleApiError,
  isDatabaseUnavailableError,
  jsonOk,
  resolveRequestLocale,
} from "@/lib/api/http";
import { sanitizeRedirectPath } from "@/lib/auth/crypto";
import {
  buildGoogleAuthorizationUrl,
  exchangeGoogleAuthCodeForProfile,
  generatePkcePair,
  GoogleOAuthExchangeError,
  GoogleOAuthNotConfiguredError,
  resolveGoogleOAuthConfig,
  type GoogleIdentityProfile,
  type GoogleOAuthConfig,
} from "@/lib/auth/providers/google";
import {
  attachOAuthTxCookie,
  attachSessionCookie,
  clearOAuthTxCookie,
  clearSessionCookie,
  getClientIpFromRequest,
  getUserAgentFromRequest,
  readAndVerifyOAuthTxCookie,
  readSessionTokenFromRequest,
} from "@/lib/auth/session";
import {
  authenticateWithGoogleProfile,
  getAuthenticatedUserFromToken,
  getAuthProvidersStatus,
  logoutSessionByToken,
  requestOtpChallenge,
  verifyOtpAndAuthenticate,
  type AuthServiceDeps,
} from "@/services/auth/authService";
import {
  authenticateAdminWithTotp,
  type AdminTotpServiceDeps,
} from "@/services/auth/adminTotpService";
import {
  createReminderForUser,
  createTrackedApplicationForUser,
  deleteReminderForUser,
  deleteUserAccountAndData,
  getAuthenticatedUserData,
  recordEligibilityHistoryForUser,
  recordRecentlyViewedForUser,
  toggleReminderForUser,
  toggleSavedSchemeForUser,
  updatePreferencesForUser,
  updateTrackedApplicationForUser,
} from "@/services/auth/userDataService";
import { farmerWizardProfileSchema } from "@/lib/api/validation";
import type { AuthenticatedUser } from "@/types/domain";

export interface AuthRouteDeps extends AuthServiceDeps, AdminTotpServiceDeps {
  googleConfig?: GoogleOAuthConfig;
  googleExchangeFn?: (params: {
    config: GoogleOAuthConfig;
    code: string;
    codeVerifier: string;
    expectedNonce: string;
  }) => Promise<GoogleIdentityProfile>;
}

const otpRequestBodySchema = z.object({
  channel: z.enum(["EMAIL", "SMS"]),
  purpose: z.enum(["LOGIN", "LINK_EMAIL", "LINK_MOBILE"]).default("LOGIN"),
  email: z.string().trim().max(255).optional(),
  phone: z.string().trim().max(32).optional(),
  countryCode: z.string().trim().max(8).default("+91"),
});

const otpVerifyBodySchema = z.object({
  channel: z.enum(["EMAIL", "SMS"]),
  purpose: z.enum(["LOGIN", "LINK_EMAIL", "LINK_MOBILE"]).default("LOGIN"),
  email: z.string().trim().max(255).optional(),
  phone: z.string().trim().max(32).optional(),
  countryCode: z.string().trim().max(8).default("+91"),
  otp: z.string().trim().min(4).max(12),
});

const adminTotpLoginBodySchema = z.object({
  email: z.string().trim().min(3).max(255),
  code: z.string().trim().min(6).max(32),
  isRecoveryCode: z.boolean().default(false),
});

const toggleSavedSchemeBodySchema = z.object({
  schemeId: z.string().trim().min(1).max(128),
  schemeSlug: z.string().trim().min(1).max(160).optional(),
});

const localizedStringSchema = z.object({
  en: z.string().min(1).max(400),
  hi: z.string().max(400).default(""),
  mr: z.string().max(400).default(""),
});

const recentlyViewedBodySchema = z.object({
  schemeId: z.string().trim().min(1).max(128),
  schemeSlug: z.string().trim().min(1).max(160),
  schemeName: localizedStringSchema,
});

const eligibilityHistoryBodySchema = z.object({
  profileSnapshot: farmerWizardProfileSchema,
  rulesetVersion: z.string().trim().min(1).max(48),
  summaryCounts: z.record(z.string(), z.number().int().min(0)).default({}),
  matchedSchemeSlugs: z.array(z.string().trim().max(160)).max(50).default([]),
});

const preferencesPatchBodySchema = z.object({
  locale: z.enum(["en", "hi", "mr"]).optional(),
  outdoorMode: z.boolean().optional(),
  selectedStateCode: z.string().trim().min(2).max(8).optional(),
  wizardProfile: farmerWizardProfileSchema.optional(),
  documentStatuses: z
    .record(
      z.string(),
      z.record(z.string(), z.enum(["HAVE", "NEED", "APPLIED"]))
    )
    .optional(),
  notificationPrefs: z
    .object({
      inApp: z.boolean(),
      sms: z.boolean(),
      quietHours: z.boolean(),
      frequency: z.enum(["IMMEDIATE", "WEEKLY"]),
    })
    .optional(),
  consents: z
    .object({
      eligibilityStorage: z.boolean(),
      reminderAlerts: z.boolean(),
      partnerCallback: z.boolean(),
    })
    .optional(),
});

const applicationStageSchema = z.enum([
  "SCHEDULED",
  "APPLIED",
  "UNDER_PROCESS",
  "APPROVED",
  "REJECTED",
  "COMPLETED",
]);

const createApplicationBodySchema = z.object({
  schemeId: z.string().trim().min(1).max(128),
  schemeSlug: z.string().trim().min(1).max(160),
  schemeName: localizedStringSchema,
  stage: applicationStageSchema.default("SCHEDULED"),
  referenceNo: z.string().trim().max(128).optional(),
  appliedOn: z.string().trim().max(32).optional(),
  nextAction: z.string().trim().min(1).max(400),
  notes: z.string().trim().max(1000).optional(),
  proofAttachmentName: z.string().trim().max(255).optional(),
});

const updateApplicationBodySchema = z.object({
  stage: applicationStageSchema,
  note: z.string().trim().max(1000).default(""),
  referenceNo: z.string().trim().max(128).optional(),
  rejectionReason: z.string().trim().max(64).optional(),
  proofAttachmentName: z.string().trim().max(255).optional(),
});

const createReminderBodySchema = z.object({
  title: z.string().trim().min(1).max(300),
  schemeId: z.string().trim().max(128).optional(),
  schemeName: z.string().trim().max(300).optional(),
  dueDate: z.string().trim().min(4).max(32),
  type: z.enum(["DOCUMENT", "DEADLINE", "FOLLOW_UP", "RENEWAL"]),
  channel: z.enum(["IN_APP", "SMS"]),
  completed: z.boolean().default(false),
});

async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiHttpError(
      400,
      "INVALID_JSON",
      "Request body must be valid JSON."
    );
  }
}

export async function requireAuthenticatedUser(
  request: NextRequest,
  deps: AuthRouteDeps = {}
): Promise<AuthenticatedUser> {
  const token = readSessionTokenFromRequest(request);
  const user = await getAuthenticatedUserFromToken(token, deps);
  if (!user) {
    throw new ApiHttpError(
      401,
      "UNAUTHENTICATED",
      "Please sign in to access or save your personal account data."
    );
  }
  return user;
}

export async function handleAuthSessionRequest(
  request: NextRequest,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  const nodeEnv = deps.nodeEnv ?? process.env.NODE_ENV ?? "development";
  const providers = getAuthProvidersStatus(nodeEnv);

  try {
    const token = readSessionTokenFromRequest(request);
    if (!token) {
      return jsonOk(
        { authenticated: false, user: null, providers },
        { locale, cacheControl: "no-store" }
      );
    }

    const user = await getAuthenticatedUserFromToken(token, deps).catch(
      () => null
    );
    return jsonOk(
      { authenticated: Boolean(user), user, providers },
      { locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleOtpRequest(
  request: NextRequest,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const body = otpRequestBodySchema.parse(await parseJsonBody(request));
    let actorUserId: string | undefined;

    if (body.purpose !== "LOGIN") {
      const actor = await requireAuthenticatedUser(request, deps);
      actorUserId = actor.id;
    }

    const result = await requestOtpChallenge(
      {
        channel: body.channel,
        purpose: body.purpose,
        email: body.email,
        phone: body.phone,
        countryCode: body.countryCode,
        ipAddress: getClientIpFromRequest(request),
        actorUserId,
      },
      deps
    );

    return jsonOk(result, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleOtpVerifyRequest(
  request: NextRequest,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  const nodeEnv = deps.nodeEnv ?? process.env.NODE_ENV ?? "development";

  try {
    const body = otpVerifyBodySchema.parse(await parseJsonBody(request));
    let actorUserId: string | undefined;

    if (body.purpose !== "LOGIN") {
      const actor = await requireAuthenticatedUser(request, deps);
      actorUserId = actor.id;
    }

    const result = await verifyOtpAndAuthenticate(
      {
        channel: body.channel,
        purpose: body.purpose,
        email: body.email,
        phone: body.phone,
        countryCode: body.countryCode,
        otp: body.otp,
        ipAddress: getClientIpFromRequest(request),
        userAgent: getUserAgentFromRequest(request),
        actorUserId,
      },
      deps
    );

    const response = jsonOk(
      {
        ok: true,
        authenticated: true,
        linked: result.linked,
        user: result.user,
      },
      { locale, cacheControl: "no-store" }
    );

    if (result.rawSessionToken && result.sessionExpiresAt) {
      attachSessionCookie(
        response,
        result.rawSessionToken,
        result.sessionExpiresAt,
        nodeEnv
      );
    }

    return response;
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminTotpLoginRequest(
  request: NextRequest,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  const nodeEnv = deps.nodeEnv ?? process.env.NODE_ENV ?? "development";

  try {
    const body = adminTotpLoginBodySchema.parse(await parseJsonBody(request));
    const result = await authenticateAdminWithTotp(
      {
        email: body.email,
        code: body.code,
        isRecoveryCode: body.isRecoveryCode,
        ipAddress: getClientIpFromRequest(request),
        userAgent: getUserAgentFromRequest(request),
      },
      deps
    );

    const response = jsonOk(
      {
        ok: true,
        authenticated: true,
        user: result.user,
        redirectTo: "/admin",
        usedRecoveryCode: result.usedRecoveryCode,
        ...(result.remainingRecoveryCodes !== undefined
          ? { remainingRecoveryCodes: result.remainingRecoveryCodes }
          : {}),
      },
      { locale, cacheControl: "no-store" }
    );

    attachSessionCookie(
      response,
      result.rawSessionToken,
      result.sessionExpiresAt,
      nodeEnv
    );

    return response;
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleGoogleStartRequest(
  request: NextRequest,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  const nodeEnv = deps.nodeEnv ?? process.env.NODE_ENV ?? "development";

  try {
    const modeParam = request.nextUrl.searchParams.get("mode");
    const mode: "login" | "link" = modeParam === "link" ? "link" : "login";
    const nextPath = sanitizeRedirectPath(
      request.nextUrl.searchParams.get("next"),
      mode === "link" ? "/me/settings" : "/me"
    );

    let linkUserId: string | undefined;
    if (mode === "link") {
      const actor = await requireAuthenticatedUser(request, deps);
      linkUserId = actor.id;
    }

    const config =
      deps.googleConfig ?? resolveGoogleOAuthConfig(request.nextUrl.origin);

    const state = crypto.randomBytes(24).toString("hex");
    const nonce = crypto.randomBytes(24).toString("hex");
    const { codeVerifier, codeChallenge } = generatePkcePair();

    const authUrl = buildGoogleAuthorizationUrl({
      config,
      state,
      nonce,
      codeChallenge,
    });

    const response = NextResponse.redirect(authUrl, { status: 302 });
    attachOAuthTxCookie(
      response,
      {
        state,
        nonce,
        codeVerifier,
        mode,
        nextPath,
        linkUserId,
      },
      nodeEnv
    );
    return response;
  } catch (err) {
    if (err instanceof GoogleOAuthNotConfiguredError) {
      const accept = request.headers.get("accept") ?? "";
      if (accept.includes("application/json")) {
        return handleApiError(
          new ApiHttpError(503, err.code, err.message),
          locale
        );
      }
      const url = new URL("/login", request.nextUrl.origin);
      url.searchParams.set("authError", "GOOGLE_OAUTH_NOT_CONFIGURED");
      return NextResponse.redirect(url, { status: 302 });
    }
    if (
      (err instanceof Error &&
        err.message.startsWith("SECURITY_CONFIGURATION_ERROR:")) ||
      isDatabaseUnavailableError(err)
    ) {
      const accept = request.headers.get("accept") ?? "";
      if (accept.includes("application/json")) {
        return handleApiError(err, locale);
      }
      const url = new URL("/login", request.nextUrl.origin);
      url.searchParams.set(
        "authError",
        isDatabaseUnavailableError(err)
          ? "DATABASE_UNAVAILABLE"
          : "AUTH_NOT_CONFIGURED"
      );
      return NextResponse.redirect(url, { status: 302 });
    }
    return handleApiError(err, locale);
  }
}

export async function handleGoogleCallbackRequest(
  request: NextRequest,
  deps: AuthRouteDeps = {}
) {
  const nodeEnv = deps.nodeEnv ?? process.env.NODE_ENV ?? "development";
  const tx = readAndVerifyOAuthTxCookie(request, nodeEnv);

  const buildErrorRedirect = (code: string, fallbackPath = "/login") => {
    const targetPath =
      tx?.mode === "link" ? "/me/settings" : sanitizeRedirectPath(fallbackPath);
    const url = new URL(targetPath, request.nextUrl.origin);
    url.searchParams.set("authError", code);
    const res = NextResponse.redirect(url, { status: 302 });
    clearOAuthTxCookie(res, nodeEnv);
    return res;
  };

  try {
    const oauthError = request.nextUrl.searchParams.get("error");
    if (oauthError) {
      return buildErrorRedirect("GOOGLE_OAUTH_CANCELLED");
    }

    const code = request.nextUrl.searchParams.get("code");
    const state = request.nextUrl.searchParams.get("state");

    if (!tx || !code || !state || state !== tx.state) {
      return buildErrorRedirect("GOOGLE_OAUTH_STATE_INVALID");
    }

    if (tx.mode === "link") {
      const actor = await getAuthenticatedUserFromToken(
        readSessionTokenFromRequest(request),
        deps
      );
      if (!actor || actor.id !== tx.linkUserId) {
        return buildErrorRedirect("UNAUTHENTICATED", "/login");
      }
    }

    const config =
      deps.googleConfig ?? resolveGoogleOAuthConfig(request.nextUrl.origin);

    const profile = deps.googleExchangeFn
      ? await deps.googleExchangeFn({
          config,
          code,
          codeVerifier: tx.codeVerifier,
          expectedNonce: tx.nonce,
        })
      : await exchangeGoogleAuthCodeForProfile({
          config,
          code,
          codeVerifier: tx.codeVerifier,
          expectedNonce: tx.nonce,
        });

    const result = await authenticateWithGoogleProfile(
      {
        profile,
        mode: tx.mode,
        linkUserId: tx.linkUserId,
        ipAddress: getClientIpFromRequest(request),
        userAgent: getUserAgentFromRequest(request),
      },
      deps
    );

    const destPath = sanitizeRedirectPath(
      tx.nextPath,
      tx.mode === "link" ? "/me/settings" : "/me"
    );
    const destUrl = new URL(destPath, request.nextUrl.origin);
    if (tx.mode === "link") {
      destUrl.searchParams.set("linked", "google");
    }

    const response = NextResponse.redirect(destUrl, { status: 302 });
    clearOAuthTxCookie(response, nodeEnv);

    if (result.rawSessionToken && result.sessionExpiresAt) {
      attachSessionCookie(
        response,
        result.rawSessionToken,
        result.sessionExpiresAt,
        nodeEnv
      );
    }

    return response;
  } catch (err) {
    if (err instanceof ApiHttpError) {
      return buildErrorRedirect(err.code);
    }
    if (err instanceof GoogleOAuthExchangeError) {
      return buildErrorRedirect(err.code);
    }
    if (err instanceof GoogleOAuthNotConfiguredError) {
      return buildErrorRedirect(err.code);
    }
    return buildErrorRedirect("GOOGLE_OAUTH_FAILED");
  }
}

export async function handleLogoutRequest(
  request: NextRequest,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  const nodeEnv = deps.nodeEnv ?? process.env.NODE_ENV ?? "development";

  try {
    const token = readSessionTokenFromRequest(request);
    await logoutSessionByToken(token, deps).catch(() => undefined);

    const response = jsonOk({ ok: true }, { locale, cacheControl: "no-store" });
    clearSessionCookie(response, nodeEnv);
    return response;
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleMeDataGetRequest(
  request: NextRequest,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const user = await requireAuthenticatedUser(request, deps);
    const data = await getAuthenticatedUserData(user.id, deps);
    return jsonOk({ user, data }, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleMeAccountDeleteRequest(
  request: NextRequest,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  const nodeEnv = deps.nodeEnv ?? process.env.NODE_ENV ?? "development";
  try {
    const user = await requireAuthenticatedUser(request, deps);
    await deleteUserAccountAndData(user.id, deps);
    const response = jsonOk(
      { ok: true, deleted: true },
      { locale, cacheControl: "no-store" }
    );
    clearSessionCookie(response, nodeEnv);
    return response;
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleMeSavedSchemeToggleRequest(
  request: NextRequest,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const user = await requireAuthenticatedUser(request, deps);
    const body = toggleSavedSchemeBodySchema.parse(await parseJsonBody(request));
    const result = await toggleSavedSchemeForUser(user.id, body, deps);
    return jsonOk(result, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleMeRecentlyViewedRequest(
  request: NextRequest,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const user = await requireAuthenticatedUser(request, deps);
    const body = recentlyViewedBodySchema.parse(await parseJsonBody(request));
    const recentlyViewed = await recordRecentlyViewedForUser(
      user.id,
      {
        schemeId: body.schemeId,
        schemeSlug: body.schemeSlug,
        schemeName: {
          en: body.schemeName.en,
          hi: body.schemeName.hi || body.schemeName.en,
          mr: body.schemeName.mr || body.schemeName.en,
        },
      },
      deps
    );
    return jsonOk({ recentlyViewed }, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleMeEligibilityHistoryRequest(
  request: NextRequest,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const user = await requireAuthenticatedUser(request, deps);
    const body = eligibilityHistoryBodySchema.parse(
      await parseJsonBody(request)
    );
    const entry = await recordEligibilityHistoryForUser(user.id, body, deps);
    return jsonOk({ entry }, { status: 201, locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleMePreferencesPatchRequest(
  request: NextRequest,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const user = await requireAuthenticatedUser(request, deps);
    const body = preferencesPatchBodySchema.parse(await parseJsonBody(request));
    const profile = await updatePreferencesForUser(user.id, body, deps);
    return jsonOk({ profile }, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleMeApplicationsCreateRequest(
  request: NextRequest,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const user = await requireAuthenticatedUser(request, deps);
    const body = createApplicationBodySchema.parse(
      await parseJsonBody(request)
    );
    const application = await createTrackedApplicationForUser(
      user.id,
      {
        ...body,
        schemeName: {
          en: body.schemeName.en,
          hi: body.schemeName.hi || body.schemeName.en,
          mr: body.schemeName.mr || body.schemeName.en,
        },
      },
      deps
    );
    return jsonOk(
      { application },
      { status: 201, locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleMeApplicationUpdateRequest(
  request: NextRequest,
  appId: string,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const user = await requireAuthenticatedUser(request, deps);
    const body = updateApplicationBodySchema.parse(
      await parseJsonBody(request)
    );
    const application = await updateTrackedApplicationForUser(
      user.id,
      appId,
      body,
      deps
    );
    return jsonOk({ application }, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleMeRemindersCreateRequest(
  request: NextRequest,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const user = await requireAuthenticatedUser(request, deps);
    const body = createReminderBodySchema.parse(await parseJsonBody(request));
    const reminder = await createReminderForUser(user.id, body, deps);
    return jsonOk(
      { reminder },
      { status: 201, locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleMeReminderToggleRequest(
  request: NextRequest,
  reminderId: string,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const user = await requireAuthenticatedUser(request, deps);
    const reminder = await toggleReminderForUser(user.id, reminderId, deps);
    return jsonOk({ reminder }, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleMeReminderDeleteRequest(
  request: NextRequest,
  reminderId: string,
  deps: AuthRouteDeps = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const user = await requireAuthenticatedUser(request, deps);
    await deleteReminderForUser(user.id, reminderId, deps);
    return jsonOk({ ok: true }, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
