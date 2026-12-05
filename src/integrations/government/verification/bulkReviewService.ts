import {
  drizzleImportPipelineRepository,
  RejectionReasonRequiredError,
  reviewImportedVersion,
  UnauthorizedReviewerRoleError,
  type ImportPipelineRepository,
  type SchemeVersionHistoryItem,
} from "@/integrations/government/shared/importService";
import type { NormalizedExternalScheme } from "@/integrations/government/shared/provenance";
import { verifyNormalizedScheme, type VerifyOptions } from "./verifier";
import type {
  AutomatedVerificationReport,
  VerificationClassification,
} from "./types";

export interface BulkReviewItemInput {
  versionId: string;
  schemeName?: string;
  classification: VerificationClassification;
  note?: string;
}

export interface BulkReviewBatchInput {
  reviewerId: string;
  reviewerRole: string;
  decision: "APPROVE" | "REJECT";
  items: BulkReviewItemInput[];
  rejectionReason?: string;
  approvalNote?: string;
  expiresInDays?: number;
  allowNeedsReviewOverride?: boolean;
}

export interface BulkReviewSuccessItem {
  versionId: string;
  schemeId: string;
  schemeName: string;
  newVerificationState: string;
  isImmutable: boolean;
}

export interface BulkReviewFailureItem {
  versionId: string;
  schemeName: string;
  classification: VerificationClassification;
  errorCode: string;
  reason: string;
}

export interface BulkReviewBatchResult {
  batchId: string;
  decision: "APPROVE" | "REJECT";
  reviewerId: string;
  totalRequested: number;
  succeededCount: number;
  failedCount: number;
  succeeded: BulkReviewSuccessItem[];
  failed: BulkReviewFailureItem[];
  executedAt: string;
}

const HARD_BLOCKED_FROM_BULK_APPROVE = new Set<VerificationClassification>([
  "CONFLICT_DETECTED",
  "OUTDATED",
  "REJECTED",
]);

/**
 * Runs Stage 7 verification over a batch of normalized scheme payloads and
 * groups results by classification for bulk human review.
 */
export function verifyAndClassifyBatch(
  schemes: NormalizedExternalScheme[],
  options: VerifyOptions = {}
): {
  reports: AutomatedVerificationReport[];
  grouped: Record<VerificationClassification, AutomatedVerificationReport[]>;
  summary: {
    total: number;
    highConfidence: number;
    needsReview: number;
    conflictDetected: number;
    outdated: number;
    rejected: number;
    thresholdsUsed: AutomatedVerificationReport["thresholdsUsed"] | null;
  };
} {
  const reports = schemes.map((s) => verifyNormalizedScheme(s, options));
  const grouped: Record<VerificationClassification, AutomatedVerificationReport[]> = {
    HIGH_CONFIDENCE: [],
    NEEDS_REVIEW: [],
    CONFLICT_DETECTED: [],
    OUTDATED: [],
    REJECTED: [],
  };

  for (const r of reports) {
    grouped[r.classification].push(r);
  }

  return {
    reports,
    grouped,
    summary: {
      total: reports.length,
      highConfidence: grouped.HIGH_CONFIDENCE.length,
      needsReview: grouped.NEEDS_REVIEW.length,
      conflictDetected: grouped.CONFLICT_DETECTED.length,
      outdated: grouped.OUTDATED.length,
      rejected: grouped.REJECTED.length,
      thresholdsUsed: reports[0]?.thresholdsUsed ?? null,
    },
  };
}

/**
 * Executes batch human approval or rejection with strict per-item safety gates.
 * - Never auto-approves from AI scores alone; requires REVIEWER / NATIONAL_LEAD actor.
 * - Enforces Two-Person Rule, Citation Gate, Immutable Version protection, and
 *   classification safety checks independently per item so one failure does not
 *   corrupt other valid items and all failures are reported explicitly.
 */
export async function executeBulkReviewBatch(
  input: BulkReviewBatchInput,
  repo: ImportPipelineRepository = drizzleImportPipelineRepository
): Promise<BulkReviewBatchResult> {
  if (input.reviewerRole !== "REVIEWER" && input.reviewerRole !== "NATIONAL_LEAD") {
    throw new UnauthorizedReviewerRoleError(input.reviewerRole);
  }

  if (input.decision === "REJECT" && (!input.rejectionReason || !input.rejectionReason.trim())) {
    throw new RejectionReasonRequiredError();
  }

  const succeeded: BulkReviewSuccessItem[] = [];
  const failed: BulkReviewFailureItem[] = [];

  for (const item of input.items) {
    const labelName = item.schemeName ?? item.versionId;

    if (input.decision === "APPROVE") {
      if (HARD_BLOCKED_FROM_BULK_APPROVE.has(item.classification)) {
        failed.push({
          versionId: item.versionId,
          schemeName: labelName,
          classification: item.classification,
          errorCode: "CLASSIFICATION_BLOCKED",
          reason: `Cannot bulk-approve scheme classified as ${item.classification}. Resolve conflicts, freshness, or invalid links first.`,
        });
        continue;
      }

      if (
        item.classification === "NEEDS_REVIEW" &&
        !input.allowNeedsReviewOverride
      ) {
        failed.push({
          versionId: item.versionId,
          schemeName: labelName,
          classification: item.classification,
          errorCode: "NEEDS_REVIEW_OVERRIDE_REQUIRED",
          reason:
            "Scheme is classified NEEDS_REVIEW due to UNKNOWN/weak evidence. Resolve gaps or pass explicit allowNeedsReviewOverride.",
        });
        continue;
      }
    }

    try {
      const updated: SchemeVersionHistoryItem = await reviewImportedVersion(
        {
          versionId: item.versionId,
          reviewerId: input.reviewerId,
          reviewerRole: input.reviewerRole,
          decision: input.decision,
          expiresInDays: input.expiresInDays,
          rejectionReason:
            input.decision === "REJECT"
              ? item.note?.trim() || input.rejectionReason?.trim()
              : undefined,
          fieldReviews: [
            {
              field: "batch_verification_summary",
              status: input.decision === "APPROVE" ? "APPROVED" : "REJECTED",
              reviewedBy: input.reviewerId,
              reviewedAt: new Date().toISOString(),
              note:
                item.note ??
                input.approvalNote ??
                `Bulk ${input.decision} (${item.classification})`,
            },
          ],
        },
        repo
      );

      succeeded.push({
        versionId: updated.versionId,
        schemeId: updated.schemeId,
        schemeName: labelName,
        newVerificationState: updated.verificationState,
        isImmutable: updated.isImmutable,
      });
    } catch (err) {
      if (err instanceof UnauthorizedReviewerRoleError) {
        throw err;
      }
      const code =
        err && typeof err === "object" && "code" in err && typeof err.code === "string"
          ? err.code
          : err instanceof Error
            ? err.name
            : "REVIEW_FAILED";
      const reason =
        err instanceof Error ? err.message : "Failed to apply review decision.";

      failed.push({
        versionId: item.versionId,
        schemeName: labelName,
        classification: item.classification,
        errorCode: code,
        reason,
      });
    }
  }

  return {
    batchId: `bulk-${Date.now()}`,
    decision: input.decision,
    reviewerId: input.reviewerId,
    totalRequested: input.items.length,
    succeededCount: succeeded.length,
    failedCount: failed.length,
    succeeded,
    failed,
    executedAt: new Date().toISOString(),
  };
}
