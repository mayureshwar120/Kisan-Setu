import type {
  ApplicationStage,
  AuthenticatedUser,
  AuthSessionResponse,
  DocumentCheckStatus,
  EligibilityHistoryEntry,
  FarmerReminder,
  FarmerWizardProfile,
  LocaleCode,
  LocalizedString,
  RecentlyViewedSchemeEntry,
  TrackedApplication,
  UserDataSyncPayload,
} from "@/types/domain";
import { ApiClientError } from "./kisansetuApi";

async function authFetch<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(path, {
    method: options.method ?? "GET",
    headers,
    credentials: "same-origin",
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const payload = (await res.json().catch(() => null)) as
    | (T & { error?: { code?: string; message?: string; details?: unknown } })
    | null;

  if (!res.ok) {
    throw new ApiClientError(
      res.status,
      payload?.error?.code ?? "HTTP_ERROR",
      payload?.error?.message ?? `Request failed with status ${res.status}`,
      payload?.error?.details
    );
  }

  return payload as T;
}

export interface OtpRequestApiResponse {
  ok: true;
  channel: "EMAIL" | "SMS";
  purpose: "LOGIN" | "LINK_EMAIL" | "LINK_MOBILE";
  maskedTarget: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  deliveryMode: "LIVE" | "DEV_MOCK";
  provider: string;
  devMockOtp?: string;
}

export interface OtpVerifyApiResponse {
  ok: true;
  authenticated: boolean;
  linked: boolean;
  user: AuthenticatedUser;
}

export interface AdminTotpLoginApiResponse {
  ok: true;
  authenticated: boolean;
  user: AuthenticatedUser;
  redirectTo: string;
  usedRecoveryCode?: boolean;
  remainingRecoveryCodes?: number;
}

export const authClient = {
  getSession(): Promise<AuthSessionResponse> {
    return authFetch<AuthSessionResponse>("/api/v1/auth/session");
  },

  requestOtp(input: {
    channel: "EMAIL" | "SMS";
    purpose?: "LOGIN" | "LINK_EMAIL" | "LINK_MOBILE";
    email?: string;
    phone?: string;
    countryCode?: string;
  }): Promise<OtpRequestApiResponse> {
    return authFetch<OtpRequestApiResponse>("/api/v1/auth/otp/request", {
      method: "POST",
      body: input,
    });
  },

  verifyOtp(input: {
    channel: "EMAIL" | "SMS";
    purpose?: "LOGIN" | "LINK_EMAIL" | "LINK_MOBILE";
    email?: string;
    phone?: string;
    countryCode?: string;
    otp: string;
  }): Promise<OtpVerifyApiResponse> {
    return authFetch<OtpVerifyApiResponse>("/api/v1/auth/otp/verify", {
      method: "POST",
      body: input,
    });
  },

  adminTotpLogin(input: {
    email: string;
    code: string;
    isRecoveryCode?: boolean;
  }): Promise<AdminTotpLoginApiResponse> {
    return authFetch<AdminTotpLoginApiResponse>("/api/v1/auth/admin/login", {
      method: "POST",
      body: input,
    });
  },

  logout(): Promise<{ ok: true }> {
    return authFetch<{ ok: true }>("/api/v1/auth/logout", {
      method: "POST",
    });
  },

  getMyData(): Promise<{ user: AuthenticatedUser; data: UserDataSyncPayload }> {
    return authFetch<{ user: AuthenticatedUser; data: UserDataSyncPayload }>(
      "/api/v1/me/data"
    );
  },

  deleteMyAccount(): Promise<{ ok: true; deleted: boolean }> {
    return authFetch<{ ok: true; deleted: boolean }>("/api/v1/me/account", {
      method: "DELETE",
    });
  },

  toggleSavedScheme(
    schemeId: string,
    schemeSlug?: string
  ): Promise<{ saved: boolean; savedSchemeIds: string[] }> {
    return authFetch<{ saved: boolean; savedSchemeIds: string[] }>(
      "/api/v1/me/saved-schemes",
      {
        method: "POST",
        body: { schemeId, schemeSlug },
      }
    );
  },

  recordRecentlyViewed(input: {
    schemeId: string;
    schemeSlug: string;
    schemeName: LocalizedString;
  }): Promise<{ recentlyViewed: RecentlyViewedSchemeEntry[] }> {
    return authFetch<{ recentlyViewed: RecentlyViewedSchemeEntry[] }>(
      "/api/v1/me/recently-viewed",
      {
        method: "POST",
        body: input,
      }
    );
  },

  saveEligibilityHistory(input: {
    profileSnapshot: FarmerWizardProfile;
    rulesetVersion: string;
    summaryCounts: Record<string, number>;
    matchedSchemeSlugs: string[];
  }): Promise<{ entry: EligibilityHistoryEntry }> {
    return authFetch<{ entry: EligibilityHistoryEntry }>(
      "/api/v1/me/eligibility-history",
      {
        method: "POST",
        body: input,
      }
    );
  },

  savePreferences(patch: {
    locale?: LocaleCode;
    outdoorMode?: boolean;
    selectedStateCode?: string;
    wizardProfile?: FarmerWizardProfile;
    documentStatuses?: Record<string, Record<string, DocumentCheckStatus>>;
    notificationPrefs?: UserDataSyncPayload["notificationPrefs"];
    consents?: UserDataSyncPayload["consents"];
  }): Promise<{ profile: unknown }> {
    return authFetch<{ profile: unknown }>("/api/v1/me/preferences", {
      method: "PATCH",
      body: patch,
    });
  },

  createApplication(input: {
    schemeId: string;
    schemeSlug: string;
    schemeName: LocalizedString;
    stage: ApplicationStage;
    referenceNo?: string;
    appliedOn?: string;
    nextAction: string;
    notes?: string;
    proofAttachmentName?: string;
  }): Promise<{ application: TrackedApplication }> {
    return authFetch<{ application: TrackedApplication }>(
      "/api/v1/me/applications",
      {
        method: "POST",
        body: input,
      }
    );
  },

  updateApplication(
    appId: string,
    input: {
      stage: ApplicationStage;
      note: string;
      referenceNo?: string;
      rejectionReason?: string;
      proofAttachmentName?: string;
    }
  ): Promise<{ application: TrackedApplication }> {
    return authFetch<{ application: TrackedApplication }>(
      `/api/v1/me/applications/${encodeURIComponent(appId)}`,
      {
        method: "PATCH",
        body: input,
      }
    );
  },

  createReminder(
    input: Omit<FarmerReminder, "id">
  ): Promise<{ reminder: FarmerReminder }> {
    return authFetch<{ reminder: FarmerReminder }>("/api/v1/me/reminders", {
      method: "POST",
      body: input,
    });
  },

  toggleReminder(reminderId: string): Promise<{ reminder: FarmerReminder }> {
    return authFetch<{ reminder: FarmerReminder }>(
      `/api/v1/me/reminders/${encodeURIComponent(reminderId)}`,
      {
        method: "PATCH",
      }
    );
  },

  deleteReminder(reminderId: string): Promise<{ ok: true }> {
    return authFetch<{ ok: true }>(
      `/api/v1/me/reminders/${encodeURIComponent(reminderId)}`,
      {
        method: "DELETE",
      }
    );
  },
};
