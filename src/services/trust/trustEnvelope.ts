import type {
  SourceCitation,
  TrustClass,
  TrustEnvelope,
  VerificationState,
} from "@/types/domain";

export const PRELIMINARY_ELIGIBILITY_DISCLAIMER =
  "Preliminary rules-based eligibility check only. Final eligibility is decided solely by the sanctioning government department.";

export interface VersionVisibilityInput {
  verificationState: VerificationState | string;
  expiresAt?: Date | string | null;
}

/**
 * Public endpoints MUST ONLY return VERIFIED and non-expired scheme versions.
 * UNVERIFIED, UNDER_REVIEW, STALE, WITHDRAWN, or versions missing/past expiresAt are excluded.
 */
export function isSchemeVersionPubliclyVisible(
  version: VersionVisibilityInput | null | undefined,
  now: Date = new Date()
): boolean {
  if (!version) return false;
  if (version.verificationState !== "VERIFIED") return false;
  if (!version.expiresAt) return false;

  const expiresDate =
    version.expiresAt instanceof Date
      ? version.expiresAt
      : new Date(version.expiresAt);

  if (Number.isNaN(expiresDate.getTime())) return false;
  return expiresDate.getTime() > now.getTime();
}

function toIsoStringOptional(
  value?: Date | string | null
): string | undefined {
  if (!value) return undefined;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value.toISOString();
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
}

export interface BuildSchemeTrustEnvelopeInput {
  trustClass?: TrustClass;
  verificationState: VerificationState;
  verifiedAt?: Date | string | null;
  expiresAt?: Date | string | null;
  sources: SourceCitation[];
  schemeVersion: string;
  rulesetVersion?: string;
  fetchedAt?: Date | string;
  isGovernmentConfirmed?: boolean;
  disclaimer?: string;
}

/**
 * Constructs a standardized TrustEnvelope for any scheme-derived payload.
 */
export function buildSchemeTrustEnvelope(
  input: BuildSchemeTrustEnvelopeInput
): TrustEnvelope {
  const trustClass: TrustClass =
    input.trustClass ??
    (input.verificationState === "VERIFIED" ? "VERIFIED" : "PRELIMINARY");

  return {
    class: trustClass,
    verificationState: input.verificationState,
    verifiedAt: toIsoStringOptional(input.verifiedAt),
    expiresAt: toIsoStringOptional(input.expiresAt),
    sources: input.sources,
    schemeVersion: input.schemeVersion,
    rulesetVersion: input.rulesetVersion,
    fetchedAt: toIsoStringOptional(input.fetchedAt) ?? new Date().toISOString(),
    isGovernmentConfirmed:
      input.isGovernmentConfirmed ??
      (trustClass === "LIVE_CONFIRMED" ? true : undefined),
    disclaimer: input.disclaimer,
  };
}

/**
 * Wraps an eligibility evaluation result with an explicit PRELIMINARY TrustEnvelope.
 * Preliminary rules-based eligibility must NEVER be marked VERIFIED or LIVE_CONFIRMED.
 */
export function buildPreliminaryEligibilityTrustEnvelope(
  schemeTrust: TrustEnvelope,
  rulesetVersion: string,
  evaluatedAt: Date = new Date()
): TrustEnvelope {
  return {
    class: "PRELIMINARY",
    verificationState: schemeTrust.verificationState,
    verifiedAt: schemeTrust.verifiedAt,
    expiresAt: schemeTrust.expiresAt,
    sources: schemeTrust.sources,
    schemeVersion: schemeTrust.schemeVersion,
    rulesetVersion,
    fetchedAt: evaluatedAt.toISOString(),
    isGovernmentConfirmed: false,
    disclaimer: PRELIMINARY_ELIGIBILITY_DISCLAIMER,
  };
}
