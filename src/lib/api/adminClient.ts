import type {
  AdminErrorReport,
  AdminSourceRecord,
  StateCoverageSummary,
} from "@/types/domain";
import type {
  AdminDashboardOverview,
  AdminSchemeSummaryItem,
  AdminTranslationsMonitorData,
  AdminUsersAuditData,
} from "@/services/admin/adminService";
import type { GovernmentSourceStatus } from "@/integrations/government/shared/source-registry";
import { ApiClientError } from "./apiError";

async function adminFetch<T>(
  path: string,
  options: { method?: "GET" | "POST" | "PATCH"; body?: unknown } = {}
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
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
      payload?.error?.message ?? `Admin API error (${res.status})`,
      payload?.error?.details
    );
  }

  return payload as T;
}

export const adminClient = {
  getOverview(): Promise<AdminDashboardOverview> {
    return adminFetch<AdminDashboardOverview>("/api/v1/admin/overview");
  },

  listSchemes(filters: { q?: string; verificationState?: string } = {}): Promise<{
    items: AdminSchemeSummaryItem[];
    total: number;
  }> {
    const params = new URLSearchParams();
    if (filters.q?.trim()) params.set("q", filters.q.trim());
    if (filters.verificationState && filters.verificationState !== "ALL") {
      params.set("verificationState", filters.verificationState);
    }
    const qs = params.toString();
    return adminFetch(`/api/v1/admin/schemes${qs ? `?${qs}` : ""}`);
  },

  getSources(): Promise<{
    sources: AdminSourceRecord[];
    connectors: GovernmentSourceStatus[];
  }> {
    return adminFetch("/api/v1/admin/sources");
  },

  runLinkHealthCheck(): Promise<{ ok: true; checkedCount: number }> {
    return adminFetch("/api/v1/admin/sources", { method: "POST" });
  },

  getCoverage(): Promise<{ states: StateCoverageSummary[] }> {
    return adminFetch("/api/v1/admin/coverage");
  },

  markStateReviewed(stateCode: string): Promise<{ ok: true; stateCode: string; date: string }> {
    return adminFetch("/api/v1/admin/coverage", {
      method: "PATCH",
      body: { stateCode },
    });
  },

  getTranslationsMonitor(): Promise<AdminTranslationsMonitorData> {
    return adminFetch("/api/v1/admin/translations");
  },

  setTranslationReviewed(input: {
    versionId: string;
    lang: "hi" | "mr";
    reviewed: boolean;
  }): Promise<{ ok: true; versionId: string; lang: string; reviewState: string }> {
    return adminFetch("/api/v1/admin/translations", {
      method: "PATCH",
      body: input,
    });
  },

  getUsersAndAudit(): Promise<AdminUsersAuditData> {
    return adminFetch("/api/v1/admin/users-audit");
  },

  startStaffEnrollment(input: {
    email: string;
    displayName?: string;
    role: "NATIONAL_LEAD" | "STATE_STEWARD" | "REVIEWER";
    allowReenroll?: boolean;
  }): Promise<{
    userId: string;
    email: string;
    displayName: string | null;
    role: string;
    otpauthUri: string;
    qrSvg: string;
    manualKey: string;
  }> {
    return adminFetch("/api/v1/admin/staff/enroll", {
      method: "POST",
      body: input,
    });
  },

  confirmStaffEnrollment(input: {
    userId: string;
    code: string;
  }): Promise<{
    ok: true;
    userId: string;
    email: string;
    role: string;
    totpEnabled: true;
    recoveryCodes: string[];
  }> {
    return adminFetch("/api/v1/admin/staff/enroll/confirm", {
      method: "POST",
      body: input,
    });
  },

  listReports(): Promise<{ reports: AdminErrorReport[] }> {
    return adminFetch("/api/v1/admin/reports");
  },

  updateReport(input: {
    reportId: string;
    status: AdminErrorReport["status"];
    resolutionNotes: string;
  }): Promise<{ report: AdminErrorReport }> {
    return adminFetch("/api/v1/admin/reports", {
      method: "PATCH",
      body: input,
    });
  },

  submitPublicReport(input: {
    schemeId?: string;
    schemeSlug?: string;
    schemeName?: string;
    category: AdminErrorReport["category"];
    description: string;
    suspiciousUrl?: string;
    reportedBy?: string;
  }): Promise<{ ok: true; report: AdminErrorReport }> {
    return adminFetch("/api/v1/reports", {
      method: "POST",
      body: input,
    });
  },

  bulkReviewVersions(input: {
    decision: "APPROVE" | "REJECT";
    items: {
      versionId: string;
      schemeName?: string;
      classification:
        | "HIGH_CONFIDENCE"
        | "NEEDS_REVIEW"
        | "CONFLICT_DETECTED"
        | "OUTDATED"
        | "REJECTED";
      note?: string;
    }[];
    rejectionReason?: string;
    approvalNote?: string;
    allowNeedsReviewOverride?: boolean;
  }): Promise<{
    batchId: string;
    decision: "APPROVE" | "REJECT";
    totalRequested: number;
    succeededCount: number;
    failedCount: number;
    succeeded: { versionId: string; schemeName: string; newVerificationState: string }[];
    failed: { versionId: string; schemeName: string; errorCode: string; reason: string }[];
  }> {
    return adminFetch("/api/v1/admin/bulk-review", {
      method: "POST",
      body: input,
    });
  },

  executeImport(input: unknown): Promise<{
    syncRun: { id: string; status: string };
    items: {
      externalSchemeId: string;
      action: string;
      verificationState: string | null;
      errorMessage?: string;
    }[];
  }> {
    return adminFetch("/api/v1/admin/import", {
      method: "POST",
      body: input,
    });
  },
};
