import { NextRequest } from "next/server";
import { z } from "zod";
import {
  ApiHttpError,
  handleApiError,
  jsonOk,
  resolveRequestLocale,
} from "@/lib/api/http";
import {
  resolveAdminAccess,
  type SourceManagementGuardOptions,
} from "@/lib/api/staffGuard";
import type { AuthServiceDeps } from "@/services/auth/authService";
import {
  confirmAdminTotpEnrollment,
  startAdminTotpEnrollment,
  type AdminTotpServiceDeps,
} from "@/services/auth/adminTotpService";
import {
  getClientIpFromRequest,
  getUserAgentFromRequest,
} from "@/lib/auth/session";
import {
  drizzleAdminManagementRepository,
  type AdminManagementRepository,
} from "@/services/admin/adminService";
import {
  drizzleImportPipelineRepository,
  executeImportBatch,
  previewImportBatch,
  type ImportPipelineRepository,
} from "@/integrations/government/shared/importService";
import { executeBulkReviewBatch } from "@/integrations/government/verification/bulkReviewService";
import { OFFICIAL_SOURCE_INVENTORY } from "@/integrations/government/shared/source-inventory";
import { verifySourceInventoryEntry } from "@/integrations/government/verification/verifier";
import {
  automatedVerifyBatchBodySchema,
  bulkReviewBatchBodySchema,
  governmentImportExecuteBodySchema,
  governmentImportPreviewBodySchema,
} from "@/lib/api/validation";
import { MySchemeConnectorService } from "@/integrations/government/myscheme/service";
import { MaharashtraGrConnectorService } from "@/integrations/government/maharashtra/gr-source";
import { getGovernmentSourceRegistryStatus } from "@/integrations/government/shared/source-registry";

async function parseJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiHttpError(400, "INVALID_JSON", "Malformed JSON request body.");
  }
}

export type AdminHandlerOptions = SourceManagementGuardOptions & {
  authDeps?: AuthServiceDeps & AdminTotpServiceDeps;
};

const adminStaffEnrollStartSchema = z.object({
  email: z.string().trim().min(3).max(255),
  displayName: z.string().trim().max(120).optional(),
  role: z.enum(["NATIONAL_LEAD", "STATE_STEWARD", "REVIEWER"]),
  allowReenroll: z.boolean().default(false),
});

const adminStaffEnrollConfirmSchema = z.object({
  userId: z.string().uuid(),
  code: z.string().trim().regex(/^\d{6}$/, "Please enter a 6-digit authenticator code."),
});

const markCoverageReviewedSchema = z.object({
  stateCode: z.string().trim().min(2).max(8),
});

const updateTranslationSchema = z.object({
  versionId: z.string().uuid(),
  lang: z.enum(["hi", "mr"]),
  reviewed: z.boolean(),
});

const publicErrorReportSchema = z.object({
  schemeId: z.string().trim().max(160).optional(),
  schemeSlug: z.string().trim().max(160).optional(),
  schemeName: z.string().trim().max(300).optional(),
  category: z.enum([
    "OUTDATED_DEADLINE",
    "WRONG_ELIGIBILITY",
    "BROKEN_LINK",
    "SUSPICIOUS_SITE",
    "TRANSLATION_ISSUE",
  ]),
  description: z.string().trim().min(5).max(2000),
  suspiciousUrl: z.string().trim().max(1000).optional(),
  reportedBy: z.string().trim().max(120).default("Anonymous Farmer"),
});

const adminUpdateReportSchema = z.object({
  reportId: z.string().uuid(),
  status: z.enum(["NEW", "TRIAGING", "RESOLVED", "DISMISSED"]),
  resolutionNotes: z.string().trim().max(1000).default(""),
});

export async function handleAdminOverviewRequest(
  request: NextRequest,
  repo: AdminManagementRepository = drizzleAdminManagementRepository,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const actor = await resolveAdminAccess(request, options);
    const overview = await repo.getOverview();
    return jsonOk({ actor, ...overview }, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminSchemesListRequest(
  request: NextRequest,
  repo: AdminManagementRepository = drizzleAdminManagementRepository,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    await resolveAdminAccess(request, options);
    const sp = request.nextUrl.searchParams;
    const items = await repo.listAdminSchemes({
      q: sp.get("q") ?? undefined,
      verificationState: sp.get("verificationState") ?? undefined,
      limit: sp.get("limit") ? Number(sp.get("limit")) : 100,
    });
    return jsonOk({ items, total: items.length }, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminSourcesGetRequest(
  request: NextRequest,
  repo: AdminManagementRepository = drizzleAdminManagementRepository,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    await resolveAdminAccess(request, options);
    const sources = await repo.listSourcesWithLinks();
    const connectors = getGovernmentSourceRegistryStatus();
    return jsonOk({ sources, connectors }, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminLinkHealthRunRequest(
  request: NextRequest,
  repo: AdminManagementRepository = drizzleAdminManagementRepository,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const actor = await resolveAdminAccess(request, options);
    const result = await repo.runOfficialLinksHealthCheck(actor.id);
    return jsonOk({ ok: true, ...result }, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminCoverageGetRequest(
  request: NextRequest,
  repo: AdminManagementRepository = drizzleAdminManagementRepository,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    await resolveAdminAccess(request, options);
    const states = await repo.listCoverageStates();
    return jsonOk({ states }, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminCoveragePatchRequest(
  request: NextRequest,
  repo: AdminManagementRepository = drizzleAdminManagementRepository,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const actor = await resolveAdminAccess(request, options);
    const parsed = markCoverageReviewedSchema.parse(await parseJson(request));
    const updated = await repo.markStateReviewedToday(parsed.stateCode, actor.id);
    return jsonOk({ ok: true, ...updated }, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminTranslationsGetRequest(
  request: NextRequest,
  repo: AdminManagementRepository = drizzleAdminManagementRepository,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    await resolveAdminAccess(request, options);
    const data = await repo.listTranslationsMonitor();
    return jsonOk(data, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminTranslationsPatchRequest(
  request: NextRequest,
  repo: AdminManagementRepository = drizzleAdminManagementRepository,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const actor = await resolveAdminAccess(request, options);
    const parsed = updateTranslationSchema.parse(await parseJson(request));
    const updated = await repo.setTranslationReviewState({
      ...parsed,
      reviewerId: actor.id,
    });
    return jsonOk({ ok: true, ...updated }, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminUsersAuditGetRequest(
  request: NextRequest,
  repo: AdminManagementRepository = drizzleAdminManagementRepository,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    await resolveAdminAccess(request, options);
    const data = await repo.listUsersAndAudit();
    return jsonOk(data, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminReportsGetRequest(
  request: NextRequest,
  repo: AdminManagementRepository = drizzleAdminManagementRepository,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    await resolveAdminAccess(request, options);
    const reports = await repo.listErrorReports();
    return jsonOk({ reports }, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminReportsPatchRequest(
  request: NextRequest,
  repo: AdminManagementRepository = drizzleAdminManagementRepository,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const actor = await resolveAdminAccess(request, options);
    const parsed = adminUpdateReportSchema.parse(await parseJson(request));
    const updated = await repo.updateErrorReportStatus({
      ...parsed,
      actorId: actor.id,
    });
    if (!updated) {
      throw new ApiHttpError(404, "NOT_FOUND", "Error report not found.");
    }
    return jsonOk({ report: updated }, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handlePublicErrorReportPostRequest(
  request: NextRequest,
  repo: AdminManagementRepository = drizzleAdminManagementRepository
) {
  const locale = resolveRequestLocale(request);
  try {
    const parsed = publicErrorReportSchema.parse(await parseJson(request));
    const created = await repo.submitErrorReport(parsed);
    return jsonOk({ ok: true, report: created }, { status: 201, locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminImportPreviewSessionRequest(
  request: NextRequest,
  importRepo: ImportPipelineRepository = drizzleImportPipelineRepository,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    await resolveAdminAccess(request, options);
    const parsed = governmentImportPreviewBodySchema.parse(await parseJson(request));
    const normalized =
      parsed.sourceSystem === "MYSCHEME"
        ? parsed.payloads.map((p) => new MySchemeConnectorService().normalizeFromPayload(p))
        : parsed.submissions.map((s) => new MaharashtraGrConnectorService().validateAndNormalize(s).normalized);
    const preview = await previewImportBatch(normalized, importRepo);
    return jsonOk(preview, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminImportExecuteSessionRequest(
  request: NextRequest,
  importRepo: ImportPipelineRepository = drizzleImportPipelineRepository,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const actor = await resolveAdminAccess(request, options);
    const parsed = governmentImportExecuteBodySchema.parse(await parseJson(request));
    const normalized =
      parsed.sourceSystem === "MYSCHEME"
        ? parsed.payloads.map((p) => new MySchemeConnectorService().normalizeFromPayload(p))
        : parsed.submissions.map((s) => new MaharashtraGrConnectorService().validateAndNormalize(s).normalized);
    const result = await executeImportBatch(
      normalized,
      {
        sourceSystem: parsed.sourceSystem,
        triggeredBy: actor.id,
        initialState: parsed.initialState,
      },
      importRepo
    );
    return jsonOk(result, { status: 201, locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminVerifyBatchSessionRequest(
  request: NextRequest,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    await resolveAdminAccess(request, options);
    const parsed = automatedVerifyBatchBodySchema.parse(await parseJson(request));
    if (parsed.sourceSystem === "INVENTORY") {
      const selected =
        parsed.entryIds && parsed.entryIds.length > 0
          ? OFFICIAL_SOURCE_INVENTORY.filter((e) => parsed.entryIds!.includes(e.id))
          : OFFICIAL_SOURCE_INVENTORY;
      const reports = selected.map((entry) =>
        verifySourceInventoryEntry(entry, { thresholds: parsed.thresholds })
      );
      return jsonOk({ reports }, { locale, cacheControl: "no-store" });
    }
    return jsonOk({ reports: [] }, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminBulkReviewSessionRequest(
  request: NextRequest,
  importRepo: ImportPipelineRepository = drizzleImportPipelineRepository,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const actor = await resolveAdminAccess(request, options);
    const parsed = bulkReviewBatchBodySchema.parse(await parseJson(request));
    const result = await executeBulkReviewBatch(
      {
        reviewerId: actor.id,
        reviewerRole: actor.role,
        decision: parsed.decision,
        items: parsed.items,
        rejectionReason: parsed.rejectionReason,
        approvalNote: parsed.approvalNote,
        expiresInDays: parsed.expiresInDays,
        allowNeedsReviewOverride: parsed.allowNeedsReviewOverride,
      },
      importRepo
    );
    return jsonOk(result, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminStaffEnrollStartRequest(
  request: NextRequest,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const actor = await resolveAdminAccess(request, {
      ...options,
      requireTotpSession: true,
    });
    if (actor.role !== "NATIONAL_LEAD") {
      throw new ApiHttpError(
        403,
        "FORBIDDEN",
        "Only NATIONAL_LEAD administrators can enroll staff authenticators."
      );
    }

    const parsed = adminStaffEnrollStartSchema.parse(await parseJson(request));
    const result = await startAdminTotpEnrollment(
      {
        email: parsed.email,
        displayName: parsed.displayName,
        role: parsed.role,
        enrolledBy: actor.id,
        allowReenroll: parsed.allowReenroll,
        ipAddress: getClientIpFromRequest(request),
        userAgent: getUserAgentFromRequest(request),
      },
      options.authDeps
    );

    return jsonOk(
      {
        userId: result.userId,
        email: result.email,
        displayName: result.displayName,
        role: result.role,
        otpauthUri: result.otpauthUri,
        qrSvg: result.qrSvg,
        manualKey: result.manualKey,
      },
      { status: 201, locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAdminStaffEnrollConfirmRequest(
  request: NextRequest,
  options: AdminHandlerOptions = {}
) {
  const locale = resolveRequestLocale(request);
  try {
    const actor = await resolveAdminAccess(request, {
      ...options,
      requireTotpSession: true,
    });
    if (actor.role !== "NATIONAL_LEAD") {
      throw new ApiHttpError(
        403,
        "FORBIDDEN",
        "Only NATIONAL_LEAD administrators can confirm staff authenticator enrollment."
      );
    }

    const parsed = adminStaffEnrollConfirmSchema.parse(await parseJson(request));
    const result = await confirmAdminTotpEnrollment(
      {
        userId: parsed.userId,
        code: parsed.code,
        ipAddress: getClientIpFromRequest(request),
        userAgent: getUserAgentFromRequest(request),
      },
      options.authDeps
    );

    return jsonOk(result, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
