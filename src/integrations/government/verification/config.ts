import type { VerificationThresholds } from "./types";

export const DEFAULT_VERIFICATION_THRESHOLDS: VerificationThresholds = {
  highConfidenceMinScore: 85,
  needsReviewMinScore: 50,
  freshnessStaleDays: 180,
  requireZeroCriticalConflicts: true,
  autoPublishForbidden: true,
};

function parseClampedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (!raw || !raw.trim()) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

export function resolveVerificationThresholds(
  overrides: Partial<Omit<VerificationThresholds, "autoPublishForbidden">> = {},
  env: Record<string, string | undefined> = process.env
): VerificationThresholds {
  const envHigh = parseClampedInt(
    env.AI_HIGH_CONFIDENCE_MIN_SCORE,
    DEFAULT_VERIFICATION_THRESHOLDS.highConfidenceMinScore,
    60,
    100
  );
  const envNeedsReview = parseClampedInt(
    env.AI_NEEDS_REVIEW_MIN_SCORE,
    DEFAULT_VERIFICATION_THRESHOLDS.needsReviewMinScore,
    20,
    95
  );
  const envFreshnessDays = parseClampedInt(
    env.AI_FRESHNESS_STALE_DAYS,
    DEFAULT_VERIFICATION_THRESHOLDS.freshnessStaleDays,
    7,
    1095
  );
  const envRequireZeroConflicts =
    env.AI_REQUIRE_ZERO_CONFLICTS === undefined
      ? DEFAULT_VERIFICATION_THRESHOLDS.requireZeroCriticalConflicts
      : env.AI_REQUIRE_ZERO_CONFLICTS !== "false";

  const highConfidenceMinScore = Math.max(
    60,
    Math.min(100, overrides.highConfidenceMinScore ?? envHigh)
  );
  const needsReviewMinScore = Math.max(
    10,
    Math.min(
      highConfidenceMinScore - 5,
      overrides.needsReviewMinScore ?? envNeedsReview
    )
  );

  return {
    highConfidenceMinScore,
    needsReviewMinScore,
    freshnessStaleDays: Math.max(
      7,
      overrides.freshnessStaleDays ?? envFreshnessDays
    ),
    requireZeroCriticalConflicts:
      overrides.requireZeroCriticalConflicts ?? envRequireZeroConflicts,
    autoPublishForbidden: true,
  };
}

export function getAiVerifierStatus(
  env: Record<string, string | undefined> = process.env
): {
  configured: boolean;
  provider: "GEMINI" | "OPENAI" | "OFFLINE_DOCUMENT_VERIFIER";
  model: string;
  autoPublishAllowed: false;
} {
  const geminiKey = env.GEMINI_API_KEY?.trim() || env.AI_VERIFICATION_API_KEY?.trim();
  const openaiKey = env.OPENAI_API_KEY?.trim();
  const requested = env.AI_VERIFICATION_PROVIDER?.trim().toLowerCase();

  if (requested === "openai" && openaiKey) {
    return {
      configured: true,
      provider: "OPENAI",
      model: env.AI_VERIFICATION_MODEL?.trim() || "gpt-4o-mini",
      autoPublishAllowed: false,
    };
  }

  if (geminiKey) {
    return {
      configured: true,
      provider: "GEMINI",
      model: env.AI_VERIFICATION_MODEL?.trim() || "gemini-2.0-flash",
      autoPublishAllowed: false,
    };
  }

  return {
    configured: false,
    provider: "OFFLINE_DOCUMENT_VERIFIER",
    model: "deterministic-document-comparator-v1",
    autoPublishAllowed: false,
  };
}
