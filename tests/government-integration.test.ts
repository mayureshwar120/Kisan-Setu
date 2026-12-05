import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { MySchemeHttpClient } from "@/integrations/government/myscheme/client";
import { MySchemeConnectorService } from "@/integrations/government/myscheme/service";
import { MaharashtraGrConnectorService } from "@/integrations/government/maharashtra/gr-source";
import {
  AutoVerificationForbiddenError,
  MissingSourceCredentialsError,
  SourceAuthorizationError,
  SourceRateLimitError,
  SourceResponseValidationError,
  SourceTimeoutError,
  UnofficialSourceRejectedError,
} from "@/integrations/government/shared/errors";
import { detectSchemeDuplicates } from "@/integrations/government/shared/deduplication";
import { getGovernmentSourceRegistryStatus } from "@/integrations/government/shared/source-registry";
import { SyncActivityLogger } from "@/integrations/government/shared/sync-logger";
import {
  executeImportBatch,
  previewImportBatch,
  RejectionReasonRequiredError,
  reviewImportedVersion,
  UnauthorizedReviewerRoleError,
  type AllowedImportInitialState,
  type ImportAuditItemResult,
  type ImportPipelineRepository,
  type SchemeVersionHistoryItem,
  type SyncRunRecord,
} from "@/integrations/government/shared/importService";
import type { NormalizedExternalScheme } from "@/integrations/government/shared/provenance";
import type { FieldReviewEntry } from "@/db/schema/schemes";
import {
  ImmutableVersionError,
  TwoPersonRuleError,
} from "@/services/schemes/schemeService";
import {
  handleGovernmentConnectorsGetRequest,
  handleGovernmentImportExecuteRequest,
  handleGovernmentImportPreviewRequest,
  handleMaharashtraGrRegisterRequest,
} from "@/lib/api/routeHandlers";

class InMemoryImportPipelineRepository implements ImportPipelineRepository {
  public schemes: {
    schemeId: string;
    slug: string;
    nameEn: string;
    nameMr?: string;
    normalizedName: string;
    level: string;
    stateCode?: string | null;
    currentVersionId: string | null;
  }[] = [];

  public versions: SchemeVersionHistoryItem[] = [];
  public externalRecords: {
    id: string;
    sourceSystem: NormalizedExternalScheme["sourceSystem"];
    externalSchemeId: string;
    sourceUrl: string;
    normalizedName: string;
    schemeId: string;
    latestVersionId: string;
    latestContentHash: string;
  }[] = [];

  public citationsByVersion = new Map<string, number>();
  public syncRuns: SyncRunRecord[] = [];
  public auditItems: { syncRunId: string; item: ImportAuditItemResult }[] = [];
  private seq = 1;

  private nextId(prefix: string): string {
    return `${prefix}-${this.seq++}`;
  }

  async listExistingSchemeIndex() {
    return this.schemes.map((sch) => {
      const ext = this.externalRecords.find((e) => e.schemeId === sch.schemeId);
      const latestVer =
        this.versions.find((v) => v.versionId === sch.currentVersionId) ??
        this.versions
          .filter((v) => v.schemeId === sch.schemeId)
          .slice(-1)[0];

      return {
        schemeId: sch.schemeId,
        slug: sch.slug,
        schemeNameEn: sch.nameEn,
        schemeNameMr: sch.nameMr,
        normalizedName: sch.normalizedName,
        level: sch.level,
        stateCode: sch.stateCode ?? null,
        sourceSystem: ext?.sourceSystem ?? null,
        externalSchemeId: ext?.externalSchemeId ?? null,
        sourceUrl: ext?.sourceUrl ?? null,
        latestVersionId: latestVer?.versionId ?? null,
        latestVersionNo: latestVer?.versionNo ?? null,
        latestVerificationState: latestVer?.verificationState ?? null,
        isImmutable: latestVer?.isImmutable ?? false,
        latestContentHash: ext?.latestContentHash ?? null,
      };
    });
  }

  async createSyncRun(input: {
    sourceSystem: NormalizedExternalScheme["sourceSystem"];
    mode: "IMPORT" | "DRY_RUN";
    triggeredBy: string;
    fetchedCount: number;
  }): Promise<SyncRunRecord> {
    const run: SyncRunRecord = {
      id: this.nextId("run"),
      sourceSystem: input.sourceSystem,
      mode: input.mode,
      status: input.mode === "DRY_RUN" ? "DRY_RUN" : "RUNNING",
      triggeredBy: input.triggeredBy,
      fetchedCount: input.fetchedCount,
      createdCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      duplicateCount: 0,
      errorCount: 0,
      summary: {},
      errorMessage: null,
      startedAt: new Date(),
      finishedAt: null,
    };
    this.syncRuns.push(run);
    return run;
  }

  async finishSyncRun(
    syncRunId: string,
    patch: {
      status: SyncRunRecord["status"];
      createdCount: number;
      updatedCount: number;
      skippedCount: number;
      duplicateCount: number;
      errorCount: number;
      summary: Record<string, unknown>;
      errorMessage?: string;
    }
  ): Promise<SyncRunRecord> {
    const run = this.syncRuns.find((r) => r.id === syncRunId)!;
    Object.assign(run, patch, {
      errorMessage: patch.errorMessage ?? null,
      finishedAt: new Date(),
    });
    return run;
  }

  async listSyncRuns(limit = 20): Promise<SyncRunRecord[]> {
    return this.syncRuns.slice(0, limit);
  }

  async createImportedSchemeRecord(input: {
    normalized: NormalizedExternalScheme;
    initialState: AllowedImportInitialState;
    triggeredBy: string;
  }) {
    const schemeId = this.nextId("sch");
    const versionId = this.nextId("ver");
    const sourceId = this.nextId("src");
    const externalRecordId = this.nextId("ext");

    this.schemes.push({
      schemeId,
      slug: input.normalized.proposedSlug,
      nameEn: input.normalized.name.en,
      nameMr: input.normalized.name.mr,
      normalizedName: input.normalized.normalizedName,
      level: input.normalized.jurisdiction.level,
      stateCode: input.normalized.jurisdiction.stateCode ?? null,
      currentVersionId: null,
    });

    this.versions.push({
      versionId,
      schemeId,
      versionNo: "v1.0",
      verificationState: input.initialState,
      createdBy: input.triggeredBy,
      reviewedBy: null,
      verifiedAt: null,
      expiresAt: null,
      rejectionReason: null,
      fieldReviews: [],
      previousVersionId: null,
      isImmutable: false,
      createdAt: new Date(),
    });

    this.citationsByVersion.set(versionId, 1);

    this.externalRecords.push({
      id: externalRecordId,
      sourceSystem: input.normalized.sourceSystem,
      externalSchemeId: input.normalized.externalSchemeId,
      sourceUrl: input.normalized.provenance.sourceUrl,
      normalizedName: input.normalized.normalizedName,
      schemeId,
      latestVersionId: versionId,
      latestContentHash: input.normalized.provenance.contentHash,
    });

    return { schemeId, versionId, sourceId, externalRecordId };
  }

  async createNewVersionForMatchedScheme(input: {
    matchedSchemeId: string;
    previousVersionId: string | null;
    normalized: NormalizedExternalScheme;
    initialState: AllowedImportInitialState;
    triggeredBy: string;
    diffSummary: string;
  }) {
    const versionId = this.nextId("ver");
    const sourceId = this.nextId("src");
    const existingCount = this.versions.filter(
      (v) => v.schemeId === input.matchedSchemeId
    ).length;

    this.versions.push({
      versionId,
      schemeId: input.matchedSchemeId,
      versionNo: `v1.${existingCount}`,
      verificationState: input.initialState,
      createdBy: input.triggeredBy,
      reviewedBy: null,
      verifiedAt: null,
      expiresAt: null,
      rejectionReason: null,
      fieldReviews: [],
      previousVersionId: input.previousVersionId,
      isImmutable: false,
      createdAt: new Date(),
    });

    this.citationsByVersion.set(versionId, 1);

    const ext = this.externalRecords.find(
      (e) =>
        e.sourceSystem === input.normalized.sourceSystem &&
        e.externalSchemeId === input.normalized.externalSchemeId
    );
    if (ext) {
      ext.latestVersionId = versionId;
      ext.latestContentHash = input.normalized.provenance.contentHash;
    }

    return { schemeId: input.matchedSchemeId, versionId, sourceId };
  }

  async recordAuditItem(input: {
    syncRunId: string;
    sourceId?: string | null;
    schemeId?: string | null;
    versionId?: string | null;
    externalSchemeId: string;
    action: ImportAuditItemResult["action"];
    duplicateMatches: Record<string, unknown>[];
    diffSummary?: string;
    errorMessage?: string;
  }) {
    this.auditItems.push({
      syncRunId: input.syncRunId,
      item: {
        externalSchemeId: input.externalSchemeId,
        schemeId: input.schemeId ?? null,
        versionId: input.versionId ?? null,
        sourceId: input.sourceId ?? null,
        action: input.action,
        verificationState: null,
        deduplication: {
          externalSchemeId: input.externalSchemeId,
          sourceSystem: "MYSCHEME",
          decision: "NEW_RECORD",
          primaryMatch: null,
          candidates: [],
          requiresNewVersion: false,
          changedFields: [],
          reason: input.diffSummary ?? "",
        },
        diffSummary: input.diffSummary,
        errorMessage: input.errorMessage,
      },
    });
  }

  async getVersionById(versionId: string) {
    return this.versions.find((v) => v.versionId === versionId) ?? null;
  }

  async countVersionCitations(versionId: string) {
    return this.citationsByVersion.get(versionId) ?? 0;
  }

  async updateVersionState(input: {
    versionId: string;
    verificationState: "UNVERIFIED" | "UNDER_REVIEW" | "VERIFIED" | "WITHDRAWN";
    reviewedBy?: string | null;
    verifiedAt?: Date | null;
    expiresAt?: Date | null;
    isImmutable?: boolean;
    rejectionReason?: string | null;
    fieldReviews?: FieldReviewEntry[];
    setSchemeCurrentVersionId?: { schemeId: string; versionId: string };
  }) {
    const ver = this.versions.find((v) => v.versionId === input.versionId)!;
    ver.verificationState = input.verificationState;
    if (input.reviewedBy !== undefined) ver.reviewedBy = input.reviewedBy;
    if (input.verifiedAt !== undefined) ver.verifiedAt = input.verifiedAt;
    if (input.expiresAt !== undefined) ver.expiresAt = input.expiresAt;
    if (input.isImmutable !== undefined) ver.isImmutable = input.isImmutable;
    if (input.rejectionReason !== undefined) {
      ver.rejectionReason = input.rejectionReason;
    }
    if (input.fieldReviews !== undefined) ver.fieldReviews = input.fieldReviews;

    if (input.setSchemeCurrentVersionId) {
      const sch = this.schemes.find(
        (s) => s.schemeId === input.setSchemeCurrentVersionId!.schemeId
      );
      if (sch) sch.currentVersionId = input.setSchemeCurrentVersionId.versionId;
    }
    return ver;
  }

  async listSchemeVersionHistory(schemeId: string) {
    return this.versions.filter((v) => v.schemeId === schemeId);
  }
}

const VALID_MYSCHEME_DETAIL = {
  slug: "pm-kisan-sample-test",
  schemeId: "MYSCHEME-AGR-101",
  schemeName: "Pradhan Mantri Kisan Samman Nidhi",
  schemeNameHi: "प्रधानमंत्री किसान सम्मान निधि",
  schemeShortTitle: "PM-KISAN",
  nodalMinistryName: "Ministry of Agriculture & Farmers Welfare",
  nodalDepartmentName: "Department of Agriculture & Farmers Welfare",
  level: "Central",
  schemeCategory: ["Agriculture,Rural & Environment"],
  tags: ["Farmer", "Income Support"],
  briefDescription: "Direct income support of Rs. 6000 per year to farmer families.",
  detailedDescription:
    "Central sector scheme providing financial assistance to landholding farmer families.",
  benefits: ["Rs. 6,000 per year in 3 installments of Rs. 2,000"],
  benefitType: "Cash",
  maxBenefitInr: 6000,
  eligibilityCriteria: ["Cultivable landholding farmer family"],
  applicationProcess: [
    {
      mode: "Online",
      steps: ["Apply via pmkisan.gov.in or CSC"],
      portalUrl: "https://pmkisan.gov.in",
    },
  ],
  officialUrl: "https://pmkisan.gov.in",
  mySchemePortalUrl: "https://www.myscheme.gov.in/schemes/pm-kisan",
  publishedDate: "2026-10-01",
  documents: [{ documentName: "Aadhaar Card", mandatory: true }],
  faqs: [{ question: "Who is eligible?", answer: "Landholding farmer families." }],
};

describe("Stage 3: myScheme Connector, Validation, Rate Limiting & Error Handling", () => {
  it("fails closed with MissingSourceCredentialsError when env credentials are absent", () => {
    assert.throws(
      () => new MySchemeHttpClient({ env: {} }),
      (err: unknown) =>
        err instanceof MissingSourceCredentialsError &&
        err.code === "MISSING_SOURCE_CREDENTIALS" &&
        err.missingEnvVars.includes("MYSCHEME_API_KEY")
    );

    const status = getGovernmentSourceRegistryStatus({});
    const myScheme = status.find((s) => s.id === "MYSCHEME")!;
    assert.equal(myScheme.configured, false);
    assert.equal(myScheme.readinessStatus, "CREDENTIALS_REQUIRED");
  });

  it("parses valid paginated myScheme responses, sends x-api-key, filters agriculture schemes, and redacts logs", async () => {
    const capturedHeaders: Headers[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      capturedHeaders.push(new Headers(init?.headers));
      const url = new URL(String(input));
      if (url.pathname.includes("/search/")) {
        const page = Number(url.searchParams.get("page") ?? "1");
        if (page === 1) {
          return new Response(
            JSON.stringify({
              items: [
                {
                  slug: "pm-kisan-sample-test",
                  schemeId: "MYSCHEME-AGR-101",
                  schemeName: "PM Kisan Farmer Support",
                  nodalMinistryName: "Ministry of Agriculture",
                  schemeCategory: ["Agriculture"],
                },
                {
                  slug: "urban-metro-pass",
                  schemeId: "MYSCHEME-URB-999",
                  schemeName: "Urban Metro Student Pass",
                  nodalMinistryName: "Ministry of Urban Affairs",
                  schemeCategory: ["Transport"],
                },
              ],
              totalCount: 3,
              page: 1,
              limit: 2,
            }),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify({
            items: [
              {
                slug: "mh-drip-subsidy",
                schemeId: "MYSCHEME-MH-202",
                schemeName: "Maharashtra Micro Irrigation Scheme",
                nodalMinistryName: "Agriculture Department",
                stateName: "Maharashtra",
                level: "State",
              },
            ],
            totalCount: 3,
            page: 2,
            limit: 2,
          }),
          { status: 200 }
        );
      }

      return new Response(JSON.stringify(VALID_MYSCHEME_DETAIL), {
        status: 200,
      });
    };

    const logger = new SyncActivityLogger();
    const client = new MySchemeHttpClient({
      config: {
        baseUrl: "https://api.myscheme.gov.in",
        apiKey: "super-secret-api-key-value",
        apiVersion: "v6.0.0",
        searchPath: "/search/{version}/schemes",
        schemeDetailPath: "/schemes/{version}/public/schemes",
        schemeDocumentsPath: "/schemes/{version}/public/schemes/{slug}/documents",
        schemeFaqsPath: "/schemes/{version}/public/schemes/{slug}/faqs",
        timeoutMs: 5000,
        maxRetries: 1,
        rateLimitMinIntervalMs: 0,
      },
      fetchFn: mockFetch,
      logger,
    });

    const service = new MySchemeConnectorService(() => client);
    const searchRes = await service.searchAgricultureSchemes({ limit: 2, maxPages: 5 });

    assert.equal(searchRes.pagesFetched, 2);
    assert.equal(searchRes.items.length, 2); // Urban Metro filtered out!
    assert.equal(capturedHeaders[0]?.get("x-api-key"), "super-secret-api-key-value");

    const normalized = await service.fetchAndNormalizeSchemeBySlug(
      "pm-kisan-sample-test"
    );
    assert.equal(normalized.sourceSystem, "MYSCHEME");
    assert.equal(normalized.externalSchemeId, "MYSCHEME-AGR-101");
    assert.equal(normalized.jurisdiction.level, "CENTRAL");
    assert.equal(normalized.provenance.sourceUrl, "https://pmkisan.gov.in");
    assert.ok(normalized.provenance.contentHash.length === 64);

    // Ensure logs never leak secret
    logger.log("INFO", "MYSCHEME", "Test secret check", {
      apiKey: "super-secret-api-key-value",
    });
    const logsText = JSON.stringify(logger.getEntries());
    assert.equal(logsText.includes("super-secret-api-key-value"), false);
  });

  it("rejects invalid payloads, handles 401/403 authorization failures, 429 rate limits, and timeouts", async () => {
    const baseCfg = {
      baseUrl: "https://api.myscheme.gov.in",
      apiKey: "test-key",
      apiVersion: "v6.0.0",
      searchPath: "/search/{version}/schemes",
      schemeDetailPath: "/schemes/{version}/public/schemes",
      schemeDocumentsPath: "/schemes/{version}/public/schemes/{slug}/documents",
      schemeFaqsPath: "/schemes/{version}/public/schemes/{slug}/faqs",
      timeoutMs: 200,
      maxRetries: 1,
      rateLimitMinIntervalMs: 0,
    };

    // Invalid schema response
    const invalidClient = new MySchemeHttpClient({
      config: baseCfg,
      fetchFn: async () => new Response(JSON.stringify({ invalid: true }), { status: 200 }),
    });
    await assert.rejects(
      () => invalidClient.getSchemeDetail("bad"),
      (err: unknown) => err instanceof SourceResponseValidationError
    );

    // 403 unauthorized response (does not retry)
    const authFailClient = new MySchemeHttpClient({
      config: baseCfg,
      fetchFn: async () => new Response("Forbidden", { status: 403 }),
    });
    await assert.rejects(
      () => authFailClient.getSchemeDetail("pm-kisan"),
      (err: unknown) =>
        err instanceof SourceAuthorizationError && err.statusCode === 403
    );

    // 429 rate limit retries then throws SourceRateLimitError
    let calls429 = 0;
    const rateLimitClient = new MySchemeHttpClient({
      config: baseCfg,
      fetchFn: async () => {
        calls429 += 1;
        return new Response("Too Many Requests", {
          status: 429,
          headers: { "retry-after": "0" },
        });
      },
    });
    await assert.rejects(
      () => rateLimitClient.getSchemeDetail("pm-kisan"),
      (err: unknown) => err instanceof SourceRateLimitError && err.statusCode === 429
    );
    assert.equal(calls429, 2);

    // Timeout
    const timeoutClient = new MySchemeHttpClient({
      config: { ...baseCfg, timeoutMs: 20, maxRetries: 0 },
      fetchFn: async (_input, init) =>
        new Promise((_, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const abortErr = new Error("Aborted");
            abortErr.name = "AbortError";
            reject(abortErr);
          });
        }),
    });
    await assert.rejects(
      () => timeoutClient.getSchemeDetail("pm-kisan"),
      (err: unknown) => err instanceof SourceTimeoutError
    );
  });

  it("rejects non-official URLs in myScheme payloads", () => {
    const service = new MySchemeConnectorService();
    assert.throws(
      () =>
        service.normalizeFromPayload({
          detail: {
            ...VALID_MYSCHEME_DETAIL,
            officialUrl: "https://fake-scheme-mirror.example.com/pm-kisan",
          },
        }),
      (err: unknown) => err instanceof UnofficialSourceRejectedError
    );
  });
});

describe("Stage 3: Maharashtra GR Connector, Marathi Preservation & Change Detection", () => {
  const grService = new MaharashtraGrConnectorService();

  it("rejects unofficial crawlers/mirrors and preserves authoritative Marathi GR + unreviewed English draft", () => {
    assert.throws(
      () =>
        grService.validateAndNormalize({
          grCode: "202611201234",
          officialUrl: "https://unofficial-gr-scraper.example.com/gr/123",
          departmentNameEn: "Dept of Agriculture, Maharashtra",
          titleMr: "ठिबक सिंचन अनुदान शासन निर्णय",
          summaryMr: "महाराष्ट्रातील शेतकऱ्यांसाठी सूक्ष्म सिंचन योजना.",
          publishedDate: "2026-11-20",
        }),
      (err: unknown) => err instanceof UnofficialSourceRejectedError
    );

    const { normalized } = grService.validateAndNormalize({
      grCode: "202611201234",
      officialUrl: "https://gr.maharashtra.gov.in/1145/Government-Resolutions",
      departmentNameEn: "Department of Agriculture, Government of Maharashtra",
      departmentNameMr: "कृषी विभाग, महाराष्ट्र शासन",
      titleMr: "सूक्ष्म सिंचन अनुदान वाढ शासन निर्णय",
      summaryMr: "अल्प व अत्यल्प भूधारक शेतकऱ्यांसाठी ८०% अनुदान लागू करण्यात येत आहे.",
      publishedDate: "2026-11-20",
      englishTranslation: {
        titleEn: "Micro Irrigation Subsidy Enhancement GR",
        summaryEn: "80% subsidy tier extended for small and marginal farmers.",
      },
    });

    assert.equal(normalized.sourceSystem, "MAHARASHTRA_GR");
    assert.equal(normalized.jurisdiction.level, "STATE");
    assert.equal(normalized.jurisdiction.stateCode, "MH");
    assert.equal(normalized.name.mr, "सूक्ष्म सिंचन अनुदान वाढ शासन निर्णय");
    assert.equal(normalized.name.mrReviewed, true);
    assert.equal(normalized.provenance.authoritativeLanguage, "mr");
    assert.equal(normalized.provenance.translationReviewRequired, true);
    assert.equal(
      (normalized.rawPayload as { authoritativeMarathiPreserved: boolean })
        .authoritativeMarathiPreserved,
      true
    );

    const noChange = grService.detectChange(
      normalized.provenance.contentHash,
      normalized
    );
    assert.equal(noChange.changed, false);

    const changed = grService.detectChange("old-hash-000", normalized);
    assert.equal(changed.changed, true);
  });
});

describe("Stage 3: Deduplication, Idempotent Imports & Two-Person Verification Workflow", () => {
  const mySchemeSvc = new MySchemeConnectorService();

  it("prevents auto-verification and performs idempotent import + safe new version on change", async () => {
    const repo = new InMemoryImportPipelineRepository();
    const schemeV1 = mySchemeSvc.normalizeFromPayload({
      detail: VALID_MYSCHEME_DETAIL,
    });

    // Never allow importing directly as VERIFIED
    await assert.rejects(
      () =>
        executeImportBatch(
          [schemeV1],
          {
            sourceSystem: "MYSCHEME",
            triggeredBy: "stf-asha",
            initialState: "VERIFIED",
          },
          repo
        ),
      (err: unknown) => err instanceof AutoVerificationForbiddenError
    );

    // First import -> CREATED_UNVERIFIED
    const run1 = await executeImportBatch(
      [schemeV1],
      {
        sourceSystem: "MYSCHEME",
        triggeredBy: "stf-asha",
        initialState: "UNVERIFIED",
      },
      repo
    );
    assert.equal(run1.syncRun.createdCount, 1);
    assert.equal(run1.items[0]?.action, "CREATED_UNVERIFIED");
    assert.equal(run1.items[0]?.verificationState, "UNVERIFIED");
    assert.equal(repo.schemes[0]?.currentVersionId, null); // Not publicly published!

    // Second identical import -> UNCHANGED_SKIPPED (idempotent!)
    const run2 = await executeImportBatch(
      [schemeV1],
      {
        sourceSystem: "MYSCHEME",
        triggeredBy: "stf-asha",
      },
      repo
    );
    assert.equal(run2.syncRun.skippedCount, 1);
    assert.equal(run2.items[0]?.action, "UNCHANGED_SKIPPED");
    assert.equal(repo.schemes.length, 1);
    assert.equal(repo.versions.length, 1);

    // Independent reviewer approves v1.0 (Two-Person Rule)
    const v1Id = repo.versions[0]!.versionId;

    // Self-approval blocked
    await assert.rejects(
      () =>
        reviewImportedVersion(
          {
            versionId: v1Id,
            reviewerId: "stf-asha",
            reviewerRole: "REVIEWER",
            decision: "APPROVE",
          },
          repo
        ),
      (err: unknown) => err instanceof TwoPersonRuleError
    );

    // Non-reviewer role blocked
    await assert.rejects(
      () =>
        reviewImportedVersion(
          {
            versionId: v1Id,
            reviewerId: "stf-editor",
            reviewerRole: "LOCALIZATION_EDITOR",
            decision: "APPROVE",
          },
          repo
        ),
      (err: unknown) => err instanceof UnauthorizedReviewerRoleError
    );

    // Independent reviewer approves
    const approved = await reviewImportedVersion(
      {
        versionId: v1Id,
        reviewerId: "stf-vikram",
        reviewerRole: "REVIEWER",
        decision: "APPROVE",
        fieldReviews: [
          {
            field: "benefits",
            status: "APPROVED",
            reviewedBy: "stf-vikram",
            reviewedAt: new Date().toISOString(),
          },
        ],
      },
      repo
    );
    assert.equal(approved.verificationState, "VERIFIED");
    assert.equal(approved.isImmutable, true);
    assert.equal(repo.schemes[0]?.currentVersionId, v1Id);

    // Now import an UPDATED payload for the same externalSchemeId -> MUST create v1.1 UNVERIFIED without overwriting v1.0!
    const schemeV2 = mySchemeSvc.normalizeFromPayload({
      detail: {
        ...VALID_MYSCHEME_DETAIL,
        benefits: ["Rs. 6,000 per year + e-KYC requirement update"],
      },
    });
    const run3 = await executeImportBatch(
      [schemeV2],
      {
        sourceSystem: "MYSCHEME",
        triggeredBy: "stf-asha",
        initialState: "UNVERIFIED",
      },
      repo
    );
    assert.equal(run3.syncRun.updatedCount, 1);
    assert.equal(run3.items[0]?.action, "NEW_VERSION_UNVERIFIED");
    assert.equal(repo.versions.length, 2);
    assert.equal(repo.versions[0]?.verificationState, "VERIFIED"); // v1.0 untouched!
    assert.equal(repo.versions[1]?.verificationState, "UNVERIFIED"); // v1.1 awaiting review!
    assert.equal(repo.versions[1]?.previousVersionId, v1Id);
    assert.equal(repo.schemes[0]?.currentVersionId, v1Id); // Public still sees verified v1.0!

    // Published immutable v1.0 cannot be altered via reviewImportedVersion
    await assert.rejects(
      () =>
        reviewImportedVersion(
          {
            versionId: v1Id,
            reviewerId: "stf-vikram",
            reviewerRole: "REVIEWER",
            decision: "REJECT",
            rejectionReason: "Attempted post-publish mutation",
          },
          repo
        ),
      (err: unknown) => err instanceof ImmutableVersionError
    );

    // Rejection requires reason
    const v2Id = repo.versions[1]!.versionId;
    await assert.rejects(
      () =>
        reviewImportedVersion(
          {
            versionId: v2Id,
            reviewerId: "stf-vikram",
            reviewerRole: "REVIEWER",
            decision: "REJECT",
            rejectionReason: "   ",
          },
          repo
        ),
      (err: unknown) => err instanceof RejectionReasonRequiredError
    );

    const rejected = await reviewImportedVersion(
      {
        versionId: v2Id,
        reviewerId: "stf-vikram",
        reviewerRole: "REVIEWER",
        decision: "REJECT",
        rejectionReason: "Duplicate wording change not reflected in official circular.",
      },
      repo
    );
    assert.equal(rejected.verificationState, "WITHDRAWN");
    assert.ok(rejected.rejectionReason?.includes("Duplicate wording"));
  });

  it("flags normalized name duplicates across different source systems", async () => {
    const repo = new InMemoryImportPipelineRepository();
    const scheme = mySchemeSvc.normalizeFromPayload({
      detail: VALID_MYSCHEME_DETAIL,
    });
    await executeImportBatch(
      [scheme],
      { sourceSystem: "MYSCHEME", triggeredBy: "stf-asha" },
      repo
    );

    const sameNameDifferentSource = mySchemeSvc.normalizeFromPayload({
      detail: {
        ...VALID_MYSCHEME_DETAIL,
        schemeId: "OTHER-EXT-999",
        slug: "pm-kisan-alt",
        officialUrl: "https://agricoop.gov.in/pmkisan",
      },
    });
    const dedup = detectSchemeDuplicates(
      sameNameDifferentSource,
      await repo.listExistingSchemeIndex()
    );
    assert.equal(dedup.decision, "DUPLICATE_FLAGGED");
    assert.equal(dedup.primaryMatch?.matchedBy, "NORMALIZED_NAME");

    const preview = await previewImportBatch([sameNameDifferentSource], repo);
    assert.equal(preview.summary.duplicatesFlagged, 1);
  });

  it("enforces Stage 2.1 staff authorization & production lockdown on Stage 3 import endpoints", async () => {
    const repo = new InMemoryImportPipelineRepository();

    // Unauthenticated -> 401
    const unauthRes = await handleGovernmentImportPreviewRequest(
      new NextRequest("http://localhost:3000/api/v1/sources/import/preview", {
        method: "POST",
        body: JSON.stringify({
          sourceSystem: "MYSCHEME",
          payloads: [{ detail: VALID_MYSCHEME_DETAIL }],
        }),
      }),
      repo,
      { nodeEnv: "test" }
    );
    assert.equal(unauthRes.status, 401);

    // Production -> 403 disabled
    const prodRes = await handleGovernmentImportExecuteRequest(
      new NextRequest("http://localhost:3000/api/v1/sources/import", {
        method: "POST",
        body: JSON.stringify({
          sourceSystem: "MYSCHEME",
          payloads: [{ detail: VALID_MYSCHEME_DETAIL }],
        }),
      }),
      repo,
      {
        staffActor: { id: "stf-lead", role: "NATIONAL_LEAD" },
        nodeEnv: "production",
      }
    );
    assert.equal(prodRes.status, 403);
    assert.equal((await prodRes.json()).error.code, "SOURCE_MANAGEMENT_DISABLED");

    // Authorized non-production -> succeeds & creates UNVERIFIED
    const auth = {
      staffActor: { id: "stf-asha", role: "STATE_STEWARD" as const },
      nodeEnv: "test",
    };

    const connRes = await handleGovernmentConnectorsGetRequest(
      new NextRequest("http://localhost:3000/api/v1/sources/connectors"),
      repo,
      auth
    );
    assert.equal(connRes.status, 200);
    const connJson = await connRes.json();
    assert.equal(connJson.connectors.length, 4);

    // Rejects VERIFIED initialState via HTTP too
    const autoVerRes = await handleGovernmentImportExecuteRequest(
      new NextRequest("http://localhost:3000/api/v1/sources/import", {
        method: "POST",
        body: JSON.stringify({
          sourceSystem: "MYSCHEME",
          payloads: [{ detail: VALID_MYSCHEME_DETAIL }],
          initialState: "VERIFIED",
        }),
      }),
      repo,
      auth
    );
    assert.equal(autoVerRes.status, 400);
    assert.equal(
      (await autoVerRes.json()).error.code,
      "AUTO_VERIFICATION_FORBIDDEN"
    );

    const grRes = await handleMaharashtraGrRegisterRequest(
      new NextRequest("http://localhost:3000/api/v1/sources/maharashtra-gr", {
        method: "POST",
        body: JSON.stringify({
          grCode: "202611240001",
          officialUrl: "https://gr.maharashtra.gov.in/1145/Government-Resolutions",
          departmentNameEn: "Dept of Agriculture, Maharashtra",
          titleMr: "शेतकरी सन्मान शासन निर्णय",
          summaryMr: "महाराष्ट्रातील शेतकऱ्यांसाठी अधिकृत शासन निर्णय.",
          publishedDate: "2026-11-24",
        }),
      }),
      repo,
      auth
    );
    assert.equal(grRes.status, 201);
    const grJson = await grRes.json();
    assert.equal(grJson.items[0].verificationState, "UNVERIFIED");
  });
});
