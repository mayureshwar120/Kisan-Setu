import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { isAllowlistedOfficialUrl } from "@/config/allowlist";
import { MaharashtraGrConnectorService } from "@/integrations/government/maharashtra/gr-source";
import { MySchemeConnectorService } from "@/integrations/government/myscheme/service";
import { detectSchemeDuplicates } from "@/integrations/government/shared/deduplication";
import {
  AutoVerificationForbiddenError,
  SourceResponseValidationError,
  UnofficialSourceRejectedError,
} from "@/integrations/government/shared/errors";
import {
  computeMissingExtractionFields,
  type AcquisitionLifecycleStage,
} from "@/integrations/government/shared/extraction";
import {
  executeImportBatch,
  previewImportBatch,
  reviewImportedVersion,
  type AllowedImportInitialState,
  type ImportAuditItemResult,
  type ImportPipelineRepository,
  type SchemeVersionHistoryItem,
  type SyncRunRecord,
} from "@/integrations/government/shared/importService";
import { getAcquisitionLifecycleBadge } from "@/integrations/government/shared/labels";
import type { NormalizedExternalScheme } from "@/integrations/government/shared/provenance";
import {
  OFFICIAL_SOURCE_INVENTORY,
  computeInventoryMissingFields,
  filterSourceInventory,
  summarizeInventoryCoverage,
  type CentralTargetCategory,
  type MaharashtraTargetCategory,
} from "@/integrations/government/shared/source-inventory";
import { handleSchemesListRequest } from "@/lib/api/routeHandlers";
import type { FieldReviewEntry } from "@/db/schema/schemes";
import {
  InMemoryPublicDataRepository,
  createTestSchemes,
} from "./helpers/mockRepositories";

class LocalImportRepo implements ImportPipelineRepository {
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

describe("Stage 6 — Official Government Scheme Data Acquisition", () => {
  it("covers all 10 Central categories and 8 Maharashtra categories using only allowlisted official .gov.in/.nic.in URLs", () => {
    const coverage = summarizeInventoryCoverage();
    const expectedCentralCategories: CentralTargetCategory[] = [
      "Agriculture & Farmer Welfare",
      "Income Support",
      "Crop Insurance",
      "Agricultural Infrastructure",
      "Irrigation",
      "Soil Health",
      "Agricultural Mechanization",
      "Livestock & Dairy",
      "Fisheries",
      "Horticulture",
    ];
    const expectedMaharashtraCategories: MaharashtraTargetCategory[] = [
      "State Agriculture Schemes",
      "Farmer Financial Assistance",
      "Crop Insurance & Relief",
      "Irrigation Subsidies",
      "Farm Equipment Subsidies",
      "Horticulture Assistance",
      "Livestock & Allied Assistance",
      "Maharashtra Farmer Welfare",
    ];

    for (const category of expectedCentralCategories) {
      assert.ok(
        coverage.centralCategoriesCovered.includes(category),
        `Missing Central category: ${category}`
      );
    }
    for (const category of expectedMaharashtraCategories) {
      assert.ok(
        coverage.maharashtraCategoriesCovered.includes(category),
        `Missing Maharashtra category: ${category}`
      );
    }

    for (const entry of OFFICIAL_SOURCE_INVENTORY) {
      assert.equal(
        isAllowlistedOfficialUrl(entry.officialSchemeUrl).allowed,
        true,
        `Unofficial scheme URL detected: ${entry.officialSchemeUrl}`
      );
      if (entry.officialGuidelineUrl !== "UNKNOWN") {
        assert.equal(
          isAllowlistedOfficialUrl(entry.officialGuidelineUrl).allowed,
          true,
          `Unofficial guideline URL detected: ${entry.officialGuidelineUrl}`
        );
      }
      assert.equal(entry.acquisitionStatus, "SOURCE_DISCOVERED");
    }

    const filteredMh = filterSourceInventory({
      jurisdiction: "MAHARASHTRA",
      status: "SOURCE_DISCOVERED",
    });
    assert.equal(filteredMh.length, coverage.maharashtraCount);
  });

  it("records missing or unconfirmed fields explicitly as UNKNOWN instead of fabricating details", () => {
    for (const entry of OFFICIAL_SOURCE_INVENTORY) {
      const missingSummary = computeInventoryMissingFields(entry);
      const missingExtraction = computeMissingExtractionFields(entry.extraction);
      assert.ok(
        missingSummary.length > 0 && missingExtraction.length > 0,
        `Inventory item ${entry.id} should track unconfirmed primary fields as UNKNOWN`
      );
      for (const key of missingExtraction) {
        assert.equal(entry.extraction[key].value, "UNKNOWN");
        assert.equal(entry.extraction[key].isUnknown, true);
      }
    }
  });

  it("rejects unofficial news/blog domains and insecure HTTP URLs while accepting newly allowlisted agri/Maharashtra domains", () => {
    assert.equal(isAllowlistedOfficialUrl("https://agriwelfare.gov.in/").allowed, true);
    assert.equal(isAllowlistedOfficialUrl("https://mahapocra.gov.in/").allowed, true);
    assert.equal(isAllowlistedOfficialUrl("https://ahd.maharashtra.gov.in/").allowed, true);
    assert.equal(isAllowlistedOfficialUrl("https://news-agri-blog.com/scheme").allowed, false);
    assert.equal(isAllowlistedOfficialUrl("http://pmkisan.gov.in/").allowed, false);

    const grConnector = new MaharashtraGrConnectorService();
    assert.throws(
      () =>
        grConnector.validateAndNormalize({
          grCode: "MH-BAD-01",
          officialUrl: "https://unofficial-news.in/gr-article",
          departmentNameEn: "Dept of Agriculture",
          titleMr: "अनधिकृत बातमी लेख",
          summaryMr: "हा अनधिकृत दुवा नाकारला गेला पाहिजे.",
          publishedDate: "2026-11-20",
        }),
      (err) => err instanceof UnofficialSourceRejectedError
    );
  });

  it("preserves original Marathi text alongside separate unreviewed English & Hindi drafts and uploaded GR document metadata", () => {
    const grConnector = new MaharashtraGrConnectorService();
    const result = grConnector.validateAndNormalize({
      grCode: "MH-KRISHI-2026-412",
      officialUrl: "https://gr.maharashtra.gov.in/1145/Government-Resolutions",
      departmentNameEn: "Department of Agriculture, Government of Maharashtra",
      titleMr: "नमो शेतकरी महासन्मान निधी शासन निर्णय नमुना",
      summaryMr:
        "राज्यातील पात्र शेतकऱ्यांना अतिरिक्त आर्थिक सहाय्य देण्याबाबत मूळ मराठी शासन निर्णय.",
      publishedDate: "UNKNOWN",
      documentFileName: "namo-shetkari-gr-2026.pdf",
      documentTextExtract:
        "शासन निर्णय क्रमांक २०२६/प्र.क्र.४१२ अन्वये मूळ मराठी अटी व शर्ती.",
      applicationDeadlines: "UNKNOWN",
      helpline: "UNKNOWN",
      englishTranslation: {
        titleEn: "Namo Shetkari Mahasanman Nidhi (Unreviewed English Draft)",
        summaryEn:
          "Unreviewed English draft translation pending bilingual verification against the Marathi GR.",
      },
    });

    const n = result.normalized;
    assert.equal(n.provenance.authoritativeLanguage, "mr");
    assert.equal(n.provenance.translationReviewRequired, true);
    assert.equal(n.provenance.sourcePublishedAt, null);
    assert.equal(n.name.mrReviewed, true);
    assert.equal(n.name.hiReviewed, false);
    assert.ok(n.provenance.docRef?.includes("namo-shetkari-gr-2026.pdf"));
    assert.ok(n.structuredExtraction);

    const unknownKeys = computeMissingExtractionFields(n.structuredExtraction!);
    assert.ok(unknownKeys.includes("applicationDeadlines"));
    assert.ok(unknownKeys.includes("helplineDetails"));
    assert.ok(unknownKeys.includes("exclusionConditions"));
  });

  it("normalizes myScheme payload, preserves provenance, and computes unknown fields cleanly", () => {
    const connector = new MySchemeConnectorService();
    const normalized = connector.normalizeFromPayload({
      detail: {
        slug: "pm-kisan-samman-nidhi-stage6",
        schemeId: "MYSCHEME-PMKISAN-S6",
        schemeName: "Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)",
        nodalMinistryName: "Ministry of Agriculture and Farmers Welfare",
        level: "Central",
        briefDescription:
          "Direct income support scheme for landholding farmer families.",
        benefits: ["Rs. 6,000 per year financial benefit"],
        eligibilityCriteria: ["Cultivable landholding farmer family"],
        officialUrl: "https://pmkisan.gov.in/",
      },
    });

    assert.equal(normalized.provenance.sourceSystem, "MYSCHEME");
    assert.equal(normalized.provenance.allowlisted, true);
    assert.ok(normalized.structuredExtraction);
    const missing = computeMissingExtractionFields(
      normalized.structuredExtraction!
    );
    assert.ok(missing.includes("applicationDeadlines"));
    assert.ok(missing.includes("helplineDetails"));
  });

  it("performs dry-run import preview, stages records strictly as UNVERIFIED, detects duplicates, and protects immutable verified versions", async () => {
    const repo = new LocalImportRepo();
    const connector = new MySchemeConnectorService();

    const v1Normalized = connector.normalizeFromPayload({
      detail: {
        slug: "soil-health-card-stage6",
        schemeId: "MYSCHEME-SHC-S6",
        schemeName: "Soil Health Card & Fertility Scheme",
        nodalMinistryName: "Ministry of Agriculture and Farmers Welfare",
        level: "Central",
        briefDescription: "Soil testing & nutrient recommendation card.",
        benefits: ["Soil nutrient status card"],
        eligibilityCriteria: ["Agricultural landholders"],
        officialUrl: "https://soilhealth.dac.gov.in/",
      },
    });

    // 1. Dry-run preview produces summary without mutating repo
    const preview = await previewImportBatch([v1Normalized], repo);
    assert.equal(preview.mode, "DRY_RUN");
    assert.equal(preview.summary.newRecords, 1);
    assert.equal(repo.schemes.length, 0);

    // 2. Rejects any attempt to auto-verify during import
    await assert.rejects(
      () =>
        executeImportBatch(
          [v1Normalized],
          {
            sourceSystem: "MYSCHEME",
            triggeredBy: "steward-1",
            initialState: "VERIFIED",
          },
          repo
        ),
      (err) => err instanceof AutoVerificationForbiddenError
    );

    // 3. Import stages record strictly as UNVERIFIED
    const batch1 = await executeImportBatch(
      [v1Normalized],
      {
        sourceSystem: "MYSCHEME",
        triggeredBy: "steward-1",
      },
      repo
    );
    assert.equal(batch1.items[0]?.action, "CREATED_UNVERIFIED");
    assert.equal(batch1.items[0]?.verificationState, "UNVERIFIED");

    // 4. Two-person review approves v1.0 and locks immutability
    const versionIdV1 = batch1.items[0]!.versionId!;
    await reviewImportedVersion(
      {
        versionId: versionIdV1,
        decision: "APPROVE",
        reviewerId: "verifier-2",
        reviewerRole: "REVIEWER",
        expiresInDays: 90,
        fieldReviews: [],
      },
      repo
    );

    const v1Record = await repo.getVersionById(versionIdV1);
    assert.equal(v1Record?.verificationState, "VERIFIED");
    assert.equal(v1Record?.isImmutable, true);

    // 5. Same content hash -> UNCHANGED_SKIP
    const samePreview = await previewImportBatch([v1Normalized], repo);
    assert.equal(samePreview.summary.unchangedSkipped, 1);

    // 6. Updated upstream content -> creates NEW unverified v1.1, leaving v1.0 VERIFIED & immutable
    const v2Normalized = connector.normalizeFromPayload({
      detail: {
        slug: "soil-health-card-stage6",
        schemeId: "MYSCHEME-SHC-S6",
        schemeName: "Soil Health Card & Fertility Scheme",
        nodalMinistryName: "Ministry of Agriculture and Farmers Welfare",
        level: "Central",
        briefDescription:
          "Updated official guideline text requiring new unverified draft version.",
        benefits: ["Soil nutrient status card", "Micronutrient advisory"],
        eligibilityCriteria: ["Agricultural landholders"],
        officialUrl: "https://soilhealth.dac.gov.in/",
      },
    });

    const batch2 = await executeImportBatch(
      [v2Normalized],
      {
        sourceSystem: "MYSCHEME",
        triggeredBy: "steward-1",
      },
      repo
    );
    assert.equal(batch2.items[0]?.action, "NEW_VERSION_UNVERIFIED");
    assert.equal(batch2.items[0]?.verificationState, "UNVERIFIED");
    assert.equal((await repo.getVersionById(versionIdV1))?.verificationState, "VERIFIED");

    // 7. Distinct external ID + different URL but same normalized name -> DUPLICATE_FLAGGED
    const duplicateNameDiffSource: NormalizedExternalScheme = {
      ...v2Normalized,
      sourceSystem: "MAHARASHTRA_GR",
      externalSchemeId: "MH-OTHER-999",
      provenance: {
        ...v2Normalized.provenance,
        sourceSystem: "MAHARASHTRA_GR",
        externalSchemeId: "MH-OTHER-999",
        sourceUrl: "https://krishi.maharashtra.gov.in/duplicate-check",
      },
    };
    const dedup = detectSchemeDuplicates(
      duplicateNameDiffSource,
      await repo.listExistingSchemeIndex()
    );
    assert.equal(dedup.decision, "DUPLICATE_FLAGGED");
  });

  it("handles malformed payloads gracefully and enforces public API exclusion of unverified imports", async () => {
    const connector = new MySchemeConnectorService();
    assert.throws(
      () => connector.normalizeFromPayload({ detail: { slug: "" } }),
      (err) => err instanceof SourceResponseValidationError
    );

    const allStages: AcquisitionLifecycleStage[] = [
      "SOURCE_DISCOVERED",
      "IMPORTED_UNVERIFIED",
      "UNDER_REVIEW",
      "VERIFIED",
      "PUBLISHED",
    ];
    const badges = allStages.map((s) => getAcquisitionLifecycleBadge(s).label);
    assert.equal(new Set(badges).size, 5);

    const repo = new InMemoryPublicDataRepository({
      schemes: createTestSchemes(),
    });
    const res = await handleSchemesListRequest(
      new NextRequest("http://localhost:3000/api/v1/schemes"),
      repo
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      items: { trust: { verificationState: string } }[];
    };
    assert.ok(body.items.length > 0);
    for (const item of body.items) {
      assert.equal(item.trust.verificationState, "VERIFIED");
    }
  });
});
