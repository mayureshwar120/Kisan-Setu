import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { INITIAL_SCHEMES } from "@/lib/mock-data/schemes";
import { MySchemeConnectorService } from "@/integrations/government/myscheme/service";
import {
  AutoVerificationForbiddenError,
  type ExternalSourceSystem,
} from "@/integrations/government/shared/errors";
import {
  executeImportBatch,
  RejectionReasonRequiredError,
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
  handleAutomatedVerifyBatchRequest,
  handleBulkReviewBatchRequest,
} from "@/lib/api/routeHandlers";
import {
  applyAiExtractionWithGuardrails,
  assessVerificationBundle,
  verifyDomainScheme,
  verifyNormalizedScheme,
} from "@/integrations/government/verification/verifier";
import { requestAiDocumentVerification } from "@/integrations/government/verification/aiProvider";
import {
  executeBulkReviewBatch,
  verifyAndClassifyBatch,
} from "@/integrations/government/verification/bulkReviewService";
import { resolveVerificationThresholds } from "@/integrations/government/verification/config";
import { getClassificationBadge } from "@/integrations/government/verification/labels";
import type { VerificationClassification } from "@/integrations/government/verification/types";

class LocalBulkReviewRepo implements ImportPipelineRepository {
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
    sourceSystem: ExternalSourceSystem;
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
        this.versions.filter((v) => v.schemeId === sch.schemeId).slice(-1)[0];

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
    sourceSystem: ExternalSourceSystem;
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
    this.versions.push({
      versionId,
      schemeId: input.matchedSchemeId,
      versionNo: `v1.${this.versions.length}`,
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

const FIXED_NOW = new Date("2026-12-05T10:00:00.000Z");

describe("Stage 7 — AI-Assisted Scheme Verification, Scoring & Bulk Approval", () => {
  it("scores high-confidence official schemes transparently, attaches evidence per field, and never auto-publishes", () => {
    const polyhouse = INITIAL_SCHEMES.find(
      (s) => s.id === "sch-mh-polyhouse-review"
    )!;
    const report = verifyDomainScheme(polyhouse, { now: FIXED_NOW });

    assert.equal(report.classification, "HIGH_CONFIDENCE");
    assert.ok(report.confidence.overallScore >= 85);
    assert.equal(report.readyForBatchHumanApproval, true);
    assert.ok(report.confidence.reasons.length >= 4);
    assert.match(report.confidence.advisoryNotice, /never|human reviewer/i);
    assert.ok(report.sourceUrls.includes("https://mahadbt.maharashtra.gov.in"));
    assert.ok(report.docRefs.includes("MIDH-MH-2026-11"));

    // Scheme stays UNDER_REVIEW in store — verifier never mutates verificationState
    assert.equal(polyhouse.trust.verificationState, "UNDER_REVIEW");

    // Field evidence records UNKNOWN explicitly for missing deadline without inventing dates
    const deadlineEvidence = report.fieldEvidence.find(
      (f) => f.fieldName === "deadlines"
    );
    assert.equal(deadlineEvidence?.status, "MISSING_UNKNOWN");
    assert.equal(deadlineEvidence?.extractedValue, "UNKNOWN");
  });

  it("classifies queue schemes accurately across HIGH_CONFIDENCE, OUTDATED, NEEDS_REVIEW, CONFLICT_DETECTED, and REJECTED", () => {
    const staleScheme = INITIAL_SCHEMES.find(
      (s) => s.id === "sch-smam-machinery"
    )!;
    const draftFixture = INITIAL_SCHEMES.find(
      (s) => s.id === "sch-demo-unverified"
    )!;

    assert.equal(
      verifyDomainScheme(staleScheme, { now: FIXED_NOW }).classification,
      "OUTDATED"
    );
    assert.equal(
      verifyDomainScheme(draftFixture, { now: FIXED_NOW }).classification,
      "NEEDS_REVIEW"
    );

    const conflictReport = assessVerificationBundle(
      {
        targetId: "conflict-1",
        schemeName: "Irrigation Subsidy Test",
        jurisdictionLabel: "Central",
        department: "DAFW",
        officialUrls: ["https://pmksy.gov.in/"],
        docRefs: ["PMKSY-2026-G1"],
        sourceKinds: ["GUIDELINE"],
        retrievedAt: "2026-12-01",
        benefits: ["Financial subsidy up to ₹50,000 for drip irrigation"],
        eligibility: ["Small and marginal farmers"],
        documents: ["Aadhaar", "7/12 extract"],
        deadlines: "UNKNOWN",
        applicationSteps: ["Apply online on official portal"],
        maxBenefitInr: 250000, // Contradicts ₹50,000 in source text!
        rawSourceText:
          "Irrigation Subsidy Test by DAFW at pmksy.gov.in provides subsidy up to Rs 50,000 for small and marginal farmers.",
      },
      { now: FIXED_NOW }
    );
    assert.equal(conflictReport.classification, "CONFLICT_DETECTED");
    assert.ok(conflictReport.conflictsDetected.length >= 1);

    const rejectedReport = assessVerificationBundle(
      {
        targetId: "reject-1",
        schemeName: "Unofficial Blog Scheme",
        jurisdictionLabel: "Central",
        department: "Unknown Blog",
        officialUrls: ["https://farming-blog.example.com/free-tractor"],
        docRefs: [],
        sourceKinds: ["PORTAL"],
        retrievedAt: "2026-12-01",
        benefits: ["Free tractor claim"],
        eligibility: [],
        documents: [],
        deadlines: "UNKNOWN",
        applicationSteps: [],
        rawSourceText: "Unverified blog post claiming free tractors.",
      },
      { now: FIXED_NOW }
    );
    assert.equal(rejectedReport.classification, "REJECTED");
    assert.ok(rejectedReport.rejectedReasons.length >= 1);
  });

  it("applies anti-hallucination guardrails when merging AI suggestions and enforces configurable thresholds", () => {
    const bundle = {
      targetId: "guard-1",
      schemeName: "PMFBY Crop Insurance Check",
      jurisdictionLabel: "Central",
      department: "Department of Agriculture & Farmers Welfare",
      officialUrls: ["https://pmfby.gov.in/"],
      docRefs: ["PMFBY-OP-2026"],
      sourceKinds: ["GUIDELINE"],
      retrievedAt: "2026-12-01",
      benefits: ["Crop loss insurance coverage for notified crops"],
      eligibility: ["Loanee and non-loanee farmers growing notified crops"],
      documents: ["Land records", "Bank passbook"],
      deadlines: "UNKNOWN",
      applicationSteps: ["Submit proposal on pmfby.gov.in or CSC"],
      rawSourceText:
        "PMFBY Crop Insurance Check by Department of Agriculture & Farmers Welfare offers crop loss insurance coverage for notified crops. Loanee and non-loanee farmers can apply via pmfby.gov.in or CSC with land records and bank passbook.",
    };

    const { merged, guardrailConflicts } = applyAiExtractionWithGuardrails(
      bundle,
      {
        deadlines: "31 December 2026", // Hallucinated — absent from rawSourceText!
        officialLinks: ["http://pmfby.gov.in/", "https://fake-portal.in/apply"],
      }
    );

    assert.equal(merged.deadlines, "UNKNOWN");
    assert.equal(merged.officialUrls.includes("https://fake-portal.in/apply"), false);
    assert.ok(guardrailConflicts.length >= 2);

    const highThresholds = resolveVerificationThresholds({
      highConfidenceMinScore: 98,
    });
    const downgraded = assessVerificationBundle(bundle, {
      now: FIXED_NOW,
      thresholds: highThresholds,
    });
    assert.equal(downgraded.classification, "NEEDS_REVIEW");

    // Verify all 5 classification badges exist and are distinct
    const allClasses: VerificationClassification[] = [
      "HIGH_CONFIDENCE",
      "NEEDS_REVIEW",
      "CONFLICT_DETECTED",
      "OUTDATED",
      "REJECTED",
    ];
    assert.equal(
      new Set(allClasses.map((c) => getClassificationBadge(c).label)).size,
      5
    );
  });

  it("handles offline AI fallback when API keys are absent and verifies grounded mocked Gemini output", async () => {
    const offline = await requestAiDocumentVerification(
      {
        schemeName: "PM-KISAN",
        officialUrl: "https://pmkisan.gov.in/",
        sourceDocumentText: "PM-KISAN provides Rs 6000 per year.",
      },
      {}
    );
    assert.equal(offline.usedAiModel, false);
    assert.equal(offline.suggestion, null);

    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      schemeName: "PM-KISAN",
                      benefits: ["Rs 6000 per year financial benefit"],
                      deadlines: "UNKNOWN",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      );

    const online = await requestAiDocumentVerification(
      {
        schemeName: "PM-KISAN",
        officialUrl: "https://pmkisan.gov.in/",
        sourceDocumentText:
          "PM-KISAN provides Rs 6000 per year financial benefit to landholding farmers.",
      },
      { GEMINI_API_KEY: "test-key-only" },
      mockFetch
    );
    assert.equal(online.usedAiModel, true);
    assert.equal(online.suggestion?.deadlines, "UNKNOWN");
  });

  it("executes batch approvals safely, reports per-item succeeded vs failed, and preserves Four-Eyes, citation & immutability rules", async () => {
    const repo = new LocalBulkReviewRepo();
    const connector = new MySchemeConnectorService();

    const makePayload = (id: string, slug: string, name: string) =>
      connector.normalizeFromPayload({
        detail: {
          slug,
          schemeId: id,
          schemeName: name,
          nodalMinistryName: "Ministry of Agriculture and Farmers Welfare",
          level: "Central",
          briefDescription: `${name} official central agriculture support scheme.`,
          benefits: ["Direct benefit subsidy up to 50% of cost"],
          eligibilityCriteria: ["Small and marginal farmers"],
          officialUrl: "https://agricoop.gov.in/",
          publishedDate: "2026-11-25",
          documents: [{ documentName: "Aadhaar Card" }],
          applicationProcess: [
            {
              mode: "Online",
              steps: ["Apply via official portal"],
              portalUrl: "https://agricoop.gov.in/",
            },
          ],
        },
      });

    const n1 = makePayload("MYS-B1", "batch-scheme-one", "Batch Agriculture Support One");
    const n2 = makePayload("MYS-B2", "batch-scheme-two", "Batch Agriculture Support Two");
    const nSelf = makePayload("MYS-B3", "batch-self-owned", "Batch Self Authored Check");
    const nConflict = makePayload("MYS-B4", "batch-conflict", "Batch Conflicted Scheme");

    const stagedBySteward = await executeImportBatch(
      [n1, n2, nConflict],
      { sourceSystem: "MYSCHEME", triggeredBy: "steward-1" },
      repo
    );
    const stagedByReviewerSelf = await executeImportBatch(
      [nSelf],
      { sourceSystem: "MYSCHEME", triggeredBy: "reviewer-2" },
      repo
    );

    // Ensure auto-verification during import remains forbidden
    await assert.rejects(
      () =>
        executeImportBatch(
          [n1],
          {
            sourceSystem: "MYSCHEME",
            triggeredBy: "steward-1",
            initialState: "VERIFIED",
          },
          repo
        ),
      (err) => err instanceof AutoVerificationForbiddenError
    );

    const ver1 = stagedBySteward.items[0]!.versionId!;
    const ver2 = stagedBySteward.items[1]!.versionId!;
    const verConflict = stagedBySteward.items[2]!.versionId!;
    const verSelf = stagedByReviewerSelf.items[0]!.versionId!;

    // Verify classification grouping helper works
    const batchClassified = verifyAndClassifyBatch([n1, n2], {
      now: FIXED_NOW,
      thresholds: { highConfidenceMinScore: 70 },
    });
    assert.equal(batchClassified.grouped.HIGH_CONFIDENCE.length, 2);

    // Unauthorized role cannot execute bulk approval
    await assert.rejects(
      () =>
        executeBulkReviewBatch(
          {
            reviewerId: "steward-1",
            reviewerRole: "STATE_STEWARD",
            decision: "APPROVE",
            items: [{ versionId: ver1, classification: "HIGH_CONFIDENCE" }],
          },
          repo
        ),
      (err) => err instanceof UnauthorizedReviewerRoleError
    );

    // Execute mixed batch as authorized reviewer-2
    const bulkResult = await executeBulkReviewBatch(
      {
        reviewerId: "reviewer-2",
        reviewerRole: "REVIEWER",
        decision: "APPROVE",
        approvalNote: "Verified batch against primary guidelines.",
        items: [
          {
            versionId: ver1,
            schemeName: "Batch Agriculture Support One",
            classification: "HIGH_CONFIDENCE",
          },
          {
            versionId: ver2,
            schemeName: "Batch Agriculture Support Two",
            classification: "HIGH_CONFIDENCE",
          },
          {
            versionId: verSelf,
            schemeName: "Batch Self Authored Check",
            classification: "HIGH_CONFIDENCE",
          },
          {
            versionId: verConflict,
            schemeName: "Batch Conflicted Scheme",
            classification: "CONFLICT_DETECTED",
          },
        ],
      },
      repo
    );

    assert.equal(bulkResult.totalRequested, 4);
    assert.equal(bulkResult.succeededCount, 2);
    assert.equal(bulkResult.failedCount, 2);
    assert.equal((await repo.getVersionById(ver1))?.verificationState, "VERIFIED");
    assert.equal((await repo.getVersionById(ver1))?.isImmutable, true);
    assert.equal((await repo.getVersionById(verSelf))?.verificationState, "UNVERIFIED");

    const selfFailure = bulkResult.failed.find((f) => f.versionId === verSelf);
    assert.equal(selfFailure?.errorCode, "FOUR_EYES_REQUIRED");
    const conflictFailure = bulkResult.failed.find((f) => f.versionId === verConflict);
    assert.equal(conflictFailure?.errorCode, "CLASSIFICATION_BLOCKED");

    // Batch rejection requires reason
    await assert.rejects(
      () =>
        executeBulkReviewBatch(
          {
            reviewerId: "reviewer-2",
            reviewerRole: "REVIEWER",
            decision: "REJECT",
            items: [{ versionId: verConflict, classification: "CONFLICT_DETECTED" }],
          },
          repo
        ),
      (err) => err instanceof RejectionReasonRequiredError
    );

    const rejectResult = await executeBulkReviewBatch(
      {
        reviewerId: "reviewer-2",
        reviewerRole: "REVIEWER",
        decision: "REJECT",
        rejectionReason: "Official circulars showed contradictory subsidy ceilings.",
        items: [
          {
            versionId: verConflict,
            schemeName: "Batch Conflicted Scheme",
            classification: "CONFLICT_DETECTED",
          },
        ],
      },
      repo
    );
    assert.equal(rejectResult.succeededCount, 1);
    assert.equal(
      (await repo.getVersionById(verConflict))?.verificationState,
      "WITHDRAWN"
    );
  });

  it("secures Stage 7 /api/v1/sources/verify and /api/v1/sources/bulk-review behind Stage 2.1 guards and verifies normalized reports cleanly", async () => {
    const unauthRes = await handleAutomatedVerifyBatchRequest(
      new NextRequest("http://localhost:3000/api/v1/sources/verify", {
        method: "POST",
        body: JSON.stringify({ sourceSystem: "INVENTORY" }),
      })
    );
    assert.equal(unauthRes.status, 401);

    const prodRes = await handleBulkReviewBatchRequest(
      new NextRequest("http://localhost:3000/api/v1/sources/bulk-review", {
        method: "POST",
        body: JSON.stringify({
          decision: "APPROVE",
          items: [{ versionId: "ver-1", classification: "HIGH_CONFIDENCE" }],
        }),
      }),
      new LocalBulkReviewRepo(),
      {
        staffActor: { id: "reviewer-2", role: "REVIEWER" },
        nodeEnv: "production",
      }
    );
    assert.equal(prodRes.status, 403);

    const staffVerifyRes = await handleAutomatedVerifyBatchRequest(
      new NextRequest("http://localhost:3000/api/v1/sources/verify", {
        method: "POST",
        body: JSON.stringify({
          sourceSystem: "INVENTORY",
          entryIds: ["inv-cen-pmkisan", "inv-mh-nsmny"],
        }),
      }),
      {
        staffActor: { id: "reviewer-2", role: "REVIEWER" },
        nodeEnv: "test",
      }
    );
    assert.equal(staffVerifyRes.status, 200);
    const body = (await staffVerifyRes.json()) as {
      reports: { targetId: string }[];
      summary: { total: number };
    };
    assert.equal(body.summary.total, 2);
    assert.equal(body.reports.length, 2);

    // Also confirm verifyNormalizedScheme produces field evidence
    const connector = new MySchemeConnectorService();
    const norm = connector.normalizeFromPayload({
      detail: {
        slug: "verify-normalized-smoke",
        schemeId: "MYS-NORM-1",
        schemeName: "Normalized Smoke Test",
        nodalMinistryName: "DAFW",
        level: "Central",
        briefDescription: "Normalized Smoke Test official scheme.",
        benefits: ["Input support benefit"],
        eligibilityCriteria: ["Registered farmers"],
        officialUrl: "https://agricoop.gov.in/",
      },
    });
    const normReport = verifyNormalizedScheme(norm, { now: FIXED_NOW });
    assert.equal(normReport.fieldEvidence.length, 8);
  });
});
