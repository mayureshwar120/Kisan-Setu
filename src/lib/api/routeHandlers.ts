import { NextRequest } from "next/server";
import {
  ApiHttpError,
  handleApiError,
  jsonError,
  jsonOk,
  resolveRequestLocale,
} from "@/lib/api/http";
import {
  assertSourceManagementAccess,
  type SourceManagementGuardOptions,
} from "@/lib/api/staffGuard";
import {
  automatedVerifyBatchBodySchema,
  bulkReviewBatchBodySchema,
  citationEntityTypeSchema,
  coverageQuerySchema,
  eligibilityEvaluateBodySchema,
  governmentImportExecuteBodySchema,
  governmentImportPreviewBodySchema,
  recordCitationBodySchema,
  recordSourceChangeBodySchema,
  registerSourceBodySchema,
  schemeListQuerySchema,
  schemeSlugParamSchema,
  searchParamsToRecord,
  searchSuggestQuerySchema,
  sourceChangesQuerySchema,
  sourceExpiryQuerySchema,
  sourceListQuerySchema,
  statesQuerySchema,
  triageSourceChangeBodySchema,
} from "@/lib/api/validation";
import { getGovernmentSourceRegistryStatus } from "@/integrations/government/shared/source-registry";
import { MySchemeConnectorService } from "@/integrations/government/myscheme/service";
import { MaharashtraGrConnectorService } from "@/integrations/government/maharashtra/gr-source";
import {
  drizzleImportPipelineRepository,
  executeImportBatch,
  previewImportBatch,
  type ImportPipelineRepository,
} from "@/integrations/government/shared/importService";
import { OFFICIAL_SOURCE_INVENTORY } from "@/integrations/government/shared/source-inventory";
import { getAiVerifierStatus } from "@/integrations/government/verification/config";
import { requestAiDocumentVerification } from "@/integrations/government/verification/aiProvider";
import {
  verifyNormalizedScheme,
  verifySourceInventoryEntry,
} from "@/integrations/government/verification/verifier";
import {
  executeBulkReviewBatch,
  verifyAndClassifyBatch,
} from "@/integrations/government/verification/bulkReviewService";
import {
  drizzlePublicDataRepository,
  type PublicDataRepository,
} from "@/services/schemes/publicSchemeRepository";
import {
  evaluatePublicEligibility,
  getApiHealth,
  getPublicCoverage,
  getPublicSchemeBySlug,
  listPublicStates,
  queryPublicSchemes,
  suggestPublicSchemes,
} from "@/services/schemes/publicSchemeService";
import {
  addCitation,
  drizzleSourceManagementRepository,
  getVerificationAndExpiryReport,
  listEntityCitations,
  listOfficialSources,
  listRecordedSourceChanges,
  recordSourceChange,
  registerSource,
  triageRecordedSourceChange,
  type SourceManagementRepository,
} from "@/services/sources/sourceService";
import { z } from "zod";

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

export async function handleSchemesListRequest(
  request: NextRequest,
  repo: PublicDataRepository = drizzlePublicDataRepository
) {
  const locale = resolveRequestLocale(request);
  try {
    const rawQuery = searchParamsToRecord(request.nextUrl.searchParams);
    const parsed = schemeListQuerySchema.parse(rawQuery);
    const data = await queryPublicSchemes(parsed, locale, repo);
    return jsonOk(data, { locale });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleSchemeDetailRequest(
  request: NextRequest,
  slugParam: string,
  repo: PublicDataRepository = drizzlePublicDataRepository
) {
  const locale = resolveRequestLocale(request);
  try {
    const slug = schemeSlugParamSchema.parse(slugParam);
    const data = await getPublicSchemeBySlug(slug, locale, repo);
    if (!data) {
      return jsonError(
        404,
        "SCHEME_NOT_FOUND",
        `Verified non-expired scheme "${slug}" was not found.`,
        undefined,
        locale
      );
    }
    return jsonOk(data, { locale });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleSearchSuggestRequest(
  request: NextRequest,
  repo: PublicDataRepository = drizzlePublicDataRepository
) {
  const locale = resolveRequestLocale(request);
  try {
    const rawQuery = searchParamsToRecord(request.nextUrl.searchParams);
    const parsed = searchSuggestQuerySchema.parse(rawQuery);
    const data = await suggestPublicSchemes(parsed, locale, repo);
    return jsonOk(data, { locale });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleStatesRequest(
  request: NextRequest,
  repo: PublicDataRepository = drizzlePublicDataRepository
) {
  const locale = resolveRequestLocale(request);
  try {
    const rawQuery = searchParamsToRecord(request.nextUrl.searchParams);
    const parsed = statesQuerySchema.parse(rawQuery);
    const data = await listPublicStates(parsed, locale, repo);
    return jsonOk(data, { locale });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleCoverageRequest(
  request: NextRequest,
  repo: PublicDataRepository = drizzlePublicDataRepository
) {
  const locale = resolveRequestLocale(request);
  try {
    const rawQuery = searchParamsToRecord(request.nextUrl.searchParams);
    const parsed = coverageQuerySchema.parse(rawQuery);
    const data = await getPublicCoverage(parsed, locale, repo);
    return jsonOk(data, { locale });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleHealthRequest(
  request: NextRequest,
  repo: PublicDataRepository = drizzlePublicDataRepository
) {
  const locale = resolveRequestLocale(request);
  try {
    const data = await getApiHealth(repo);
    return jsonOk(data, {
      locale,
      cacheControl: "no-store",
    });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleEligibilityEvaluateRequest(
  request: NextRequest,
  repo: PublicDataRepository = drizzlePublicDataRepository
) {
  const locale = resolveRequestLocale(request);
  try {
    const body = await parseJsonBody(request);
    const parsed = eligibilityEvaluateBodySchema.parse(body);
    const data = await evaluatePublicEligibility(parsed, locale, repo);
    return jsonOk(data, { locale, cacheControl: "no-store" });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleSourcesListRequest(
  request: NextRequest,
  repo: SourceManagementRepository = drizzleSourceManagementRepository,
  authOptions?: SourceManagementGuardOptions
) {
  const locale = resolveRequestLocale(request);
  try {
    assertSourceManagementAccess(authOptions);
    const rawQuery = searchParamsToRecord(request.nextUrl.searchParams);
    const parsed = sourceListQuerySchema.parse(rawQuery);
    const items = await listOfficialSources(parsed, repo);
    return jsonOk(
      {
        items,
        count: items.length,
        meta: { locale, fetchedAt: new Date().toISOString() },
      },
      { locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleSourcesCreateRequest(
  request: NextRequest,
  repo: SourceManagementRepository = drizzleSourceManagementRepository,
  authOptions?: SourceManagementGuardOptions
) {
  const locale = resolveRequestLocale(request);
  try {
    assertSourceManagementAccess(authOptions);
    const body = await parseJsonBody(request);
    const parsed = registerSourceBodySchema.parse(body);
    const created = await registerSource(
      {
        ...parsed,
        retrievedAt: parsed.retrievedAt ?? new Date(),
      },
      repo
    );
    return jsonOk(
      {
        source: {
          ...created,
          retrievedAt: created.retrievedAt.toISOString(),
          createdAt: created.createdAt.toISOString(),
        },
        meta: { locale, createdAt: new Date().toISOString() },
      },
      { status: 201, locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

const citationsQuerySchema = z.object({
  entityType: citationEntityTypeSchema,
  entityId: z.string().uuid(),
});

export async function handleCitationsListRequest(
  request: NextRequest,
  repo: SourceManagementRepository = drizzleSourceManagementRepository,
  authOptions?: SourceManagementGuardOptions
) {
  const locale = resolveRequestLocale(request);
  try {
    assertSourceManagementAccess(authOptions);
    const rawQuery = searchParamsToRecord(request.nextUrl.searchParams);
    const parsed = citationsQuerySchema.parse(rawQuery);
    const items = await listEntityCitations(
      parsed.entityType,
      parsed.entityId,
      repo
    );
    return jsonOk(
      {
        items: items.map((item) => ({
          ...item,
          createdAt: item.createdAt.toISOString(),
          source: {
            ...item.source,
            retrievedAt: item.source.retrievedAt.toISOString(),
            createdAt: item.source.createdAt.toISOString(),
          },
        })),
        count: items.length,
        meta: { locale, fetchedAt: new Date().toISOString() },
      },
      { locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleCitationsCreateRequest(
  request: NextRequest,
  repo: SourceManagementRepository = drizzleSourceManagementRepository,
  authOptions?: SourceManagementGuardOptions
) {
  const locale = resolveRequestLocale(request);
  try {
    assertSourceManagementAccess(authOptions);
    const body = await parseJsonBody(request);
    const parsed = recordCitationBodySchema.parse(body);
    const created = await addCitation(parsed, repo);
    return jsonOk(
      {
        citation: {
          ...created,
          createdAt: created.createdAt.toISOString(),
        },
        meta: { locale, createdAt: new Date().toISOString() },
      },
      { status: 201, locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleSourceChangesListRequest(
  request: NextRequest,
  repo: SourceManagementRepository = drizzleSourceManagementRepository,
  authOptions?: SourceManagementGuardOptions
) {
  const locale = resolveRequestLocale(request);
  try {
    assertSourceManagementAccess(authOptions);
    const rawQuery = searchParamsToRecord(request.nextUrl.searchParams);
    const parsed = sourceChangesQuerySchema.parse(rawQuery);
    const items = await listRecordedSourceChanges(parsed, repo);
    return jsonOk(
      {
        items: items.map((c) => ({
          ...c,
          detectedAt: c.detectedAt.toISOString(),
        })),
        count: items.length,
        meta: { locale, fetchedAt: new Date().toISOString() },
      },
      { locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleSourceChangesCreateRequest(
  request: NextRequest,
  repo: SourceManagementRepository = drizzleSourceManagementRepository,
  authOptions?: SourceManagementGuardOptions
) {
  const locale = resolveRequestLocale(request);
  try {
    assertSourceManagementAccess(authOptions);
    const body = await parseJsonBody(request);
    const parsed = recordSourceChangeBodySchema.parse(body);
    const created = await recordSourceChange(parsed, repo);
    return jsonOk(
      {
        change: {
          ...created,
          detectedAt: created.detectedAt.toISOString(),
        },
        meta: { locale, createdAt: new Date().toISOString() },
      },
      { status: 201, locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleSourceChangesTriageRequest(
  request: NextRequest,
  repo: SourceManagementRepository = drizzleSourceManagementRepository,
  authOptions?: SourceManagementGuardOptions
) {
  const locale = resolveRequestLocale(request);
  try {
    const actor = assertSourceManagementAccess(authOptions);
    const body = await parseJsonBody(request);
    const parsed = triageSourceChangeBodySchema.parse(body);
    const updated = await triageRecordedSourceChange(
      parsed.changeId,
      {
        triageState: parsed.triageState,
        assessedBy: actor.id,
      },
      repo
    );
    if (!updated) {
      return jsonError(
        404,
        "SOURCE_CHANGE_NOT_FOUND",
        "Source change record was not found.",
        undefined,
        locale
      );
    }
    return jsonOk(
      {
        change: {
          ...updated,
          detectedAt: updated.detectedAt.toISOString(),
        },
        meta: { locale, updatedAt: new Date().toISOString() },
      },
      { locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleSourceExpiryGetRequest(
  request: NextRequest,
  repo: SourceManagementRepository = drizzleSourceManagementRepository,
  authOptions?: SourceManagementGuardOptions
) {
  const locale = resolveRequestLocale(request);
  try {
    assertSourceManagementAccess(authOptions);
    const rawQuery = searchParamsToRecord(request.nextUrl.searchParams);
    const parsed = sourceExpiryQuerySchema.parse(rawQuery);
    const report = await getVerificationAndExpiryReport(parsed, repo);
    return jsonOk(
      {
        ...report,
        meta: { locale, fetchedAt: new Date().toISOString() },
      },
      { locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleGovernmentConnectorsGetRequest(
  request: NextRequest,
  importRepo: ImportPipelineRepository = drizzleImportPipelineRepository,
  authOptions?: SourceManagementGuardOptions
) {
  const locale = resolveRequestLocale(request);
  try {
    assertSourceManagementAccess(authOptions);
    const connectors = getGovernmentSourceRegistryStatus();
    let syncRuns: unknown[] = [];
    let databaseConnected = true;

    try {
      syncRuns = await importRepo.listSyncRuns(20);
    } catch {
      databaseConnected = false;
      syncRuns = [];
    }

    return jsonOk(
      {
        connectors,
        syncRuns,
        databaseConnected,
        meta: { locale, fetchedAt: new Date().toISOString() },
      },
      { locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

function normalizePayloadsForSource(
  parsed:
    | { sourceSystem: "MYSCHEME"; payloads: unknown[] }
    | { sourceSystem: "MAHARASHTRA_GR"; submissions: unknown[] }
) {
  if (parsed.sourceSystem === "MYSCHEME") {
    const myScheme = new MySchemeConnectorService();
    return parsed.payloads.map((p) => myScheme.normalizeFromPayload(p));
  }
  const mhGr = new MaharashtraGrConnectorService();
  return parsed.submissions.map((s) => mhGr.validateAndNormalize(s).normalized);
}

export async function handleGovernmentImportPreviewRequest(
  request: NextRequest,
  importRepo: ImportPipelineRepository = drizzleImportPipelineRepository,
  authOptions?: SourceManagementGuardOptions
) {
  const locale = resolveRequestLocale(request);
  try {
    assertSourceManagementAccess(authOptions);
    const body = await parseJsonBody(request);
    const parsed = governmentImportPreviewBodySchema.parse(body);
    const normalized = normalizePayloadsForSource(parsed);
    const preview = await previewImportBatch(normalized, importRepo);

    return jsonOk(
      {
        ...preview,
        meta: { locale, previewedAt: new Date().toISOString() },
      },
      { locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleGovernmentImportExecuteRequest(
  request: NextRequest,
  importRepo: ImportPipelineRepository = drizzleImportPipelineRepository,
  authOptions?: SourceManagementGuardOptions
) {
  const locale = resolveRequestLocale(request);
  try {
    const actor = assertSourceManagementAccess(authOptions);
    const body = await parseJsonBody(request);
    const parsed = governmentImportExecuteBodySchema.parse(body);
    const normalized = normalizePayloadsForSource(parsed);
    const result = await executeImportBatch(
      normalized,
      {
        sourceSystem: parsed.sourceSystem,
        triggeredBy: actor.id,
        initialState: parsed.initialState,
      },
      importRepo
    );

    return jsonOk(
      {
        ...result,
        meta: { locale, importedAt: new Date().toISOString() },
      },
      { status: 201, locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleMaharashtraGrRegisterRequest(
  request: NextRequest,
  importRepo: ImportPipelineRepository = drizzleImportPipelineRepository,
  authOptions?: SourceManagementGuardOptions
) {
  const locale = resolveRequestLocale(request);
  try {
    const actor = assertSourceManagementAccess(authOptions);
    const body = await parseJsonBody(request);
    const grService = new MaharashtraGrConnectorService();
    const { normalized } = grService.validateAndNormalize(body);

    const result = await executeImportBatch(
      [normalized],
      {
        sourceSystem: "MAHARASHTRA_GR",
        triggeredBy: actor.id,
        initialState: "UNVERIFIED",
      },
      importRepo
    );

    return jsonOk(
      {
        normalized,
        ...result,
        meta: { locale, importedAt: new Date().toISOString() },
      },
      { status: 201, locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleAutomatedVerifyBatchRequest(
  request: NextRequest,
  authOptions?: SourceManagementGuardOptions
) {
  const locale = resolveRequestLocale(request);
  try {
    assertSourceManagementAccess(authOptions);
    const body = await parseJsonBody(request);
    const parsed = automatedVerifyBatchBodySchema.parse(body);

    if (parsed.sourceSystem === "INVENTORY") {
      const selected =
        parsed.entryIds && parsed.entryIds.length > 0
          ? OFFICIAL_SOURCE_INVENTORY.filter((e) =>
              parsed.entryIds!.includes(e.id)
            )
          : OFFICIAL_SOURCE_INVENTORY;

      const reports = selected.map((entry) =>
        verifySourceInventoryEntry(entry, { thresholds: parsed.thresholds })
      );
      return jsonOk(
        {
          aiStatus: getAiVerifierStatus(),
          reports,
          summary: {
            total: reports.length,
            highConfidence: reports.filter(
              (r) => r.classification === "HIGH_CONFIDENCE"
            ).length,
            needsReview: reports.filter(
              (r) => r.classification === "NEEDS_REVIEW"
            ).length,
            conflictDetected: reports.filter(
              (r) => r.classification === "CONFLICT_DETECTED"
            ).length,
            outdated: reports.filter((r) => r.classification === "OUTDATED").length,
            rejected: reports.filter((r) => r.classification === "REJECTED").length,
          },
          meta: { locale, assessedAt: new Date().toISOString() },
        },
        { locale, cacheControl: "no-store" }
      );
    }

    const normalized = normalizePayloadsForSource(parsed);
    const aiStatus = getAiVerifierStatus();

    if (parsed.useAiModel && aiStatus.configured) {
      const reports = await Promise.all(
        normalized.map(async (item) => {
          const aiRes = await requestAiDocumentVerification({
            schemeName: item.name.en,
            officialUrl: item.provenance.sourceUrl,
            sourceDocumentText: JSON.stringify(item.rawPayload),
            authoritativeLanguage: item.provenance.authoritativeLanguage,
          });
          return verifyNormalizedScheme(item, {
            thresholds: parsed.thresholds,
            aiSuggestion: aiRes.suggestion ?? undefined,
            verifierMode: aiRes.usedAiModel
              ? "AI_MODEL_ASSISTED"
              : "DOCUMENT_RULE_VERIFIER",
          });
        })
      );

      return jsonOk(
        {
          aiStatus,
          reports,
          meta: { locale, assessedAt: new Date().toISOString() },
        },
        { locale, cacheControl: "no-store" }
      );
    }

    const batch = verifyAndClassifyBatch(normalized, {
      thresholds: parsed.thresholds,
    });
    return jsonOk(
      {
        aiStatus,
        ...batch,
        meta: { locale, assessedAt: new Date().toISOString() },
      },
      { locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function handleBulkReviewBatchRequest(
  request: NextRequest,
  importRepo: ImportPipelineRepository = drizzleImportPipelineRepository,
  authOptions?: SourceManagementGuardOptions
) {
  const locale = resolveRequestLocale(request);
  try {
    const actor = assertSourceManagementAccess(authOptions);
    const body = await parseJsonBody(request);
    const parsed = bulkReviewBatchBodySchema.parse(body);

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

    return jsonOk(
      {
        ...result,
        meta: { locale, executedAt: result.executedAt },
      },
      { locale, cacheControl: "no-store" }
    );
  } catch (err) {
    return handleApiError(err, locale);
  }
}
