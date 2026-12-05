import type { ExternalSourceSystem } from "./errors";
import { canonicalizeUrl, normalizeSchemeName } from "./normalizer";
import type { NormalizedExternalScheme } from "./provenance";

export interface ExistingSchemeIndexEntry {
  schemeId: string;
  slug: string;
  schemeNameEn: string;
  schemeNameMr?: string;
  normalizedName: string;
  level: string;
  stateCode?: string | null;
  sourceSystem?: ExternalSourceSystem | null;
  externalSchemeId?: string | null;
  sourceUrl?: string | null;
  latestVersionId?: string | null;
  latestVersionNo?: string | null;
  latestVerificationState?: string | null;
  isImmutable?: boolean;
  latestContentHash?: string | null;
}

export type DuplicateMatchReason =
  | "EXTERNAL_ID"
  | "SOURCE_URL"
  | "NORMALIZED_NAME";

export interface DuplicateCandidateMatch {
  schemeId: string;
  slug: string;
  matchedBy: DuplicateMatchReason;
  confidence: number;
  existingVerificationState: string | null;
  isImmutable: boolean;
}

export type DeduplicationDecision =
  | "NEW_RECORD"
  | "UNCHANGED_SKIP"
  | "UPDATED_NEW_VERSION"
  | "DUPLICATE_FLAGGED";

export interface DuplicateDetectionReport {
  externalSchemeId: string;
  sourceSystem: ExternalSourceSystem;
  decision: DeduplicationDecision;
  primaryMatch: DuplicateCandidateMatch | null;
  candidates: DuplicateCandidateMatch[];
  requiresNewVersion: boolean;
  changedFields: string[];
  reason: string;
}

function tokenJaccardSimilarity(a: string, b: string): number {
  const setA = new Set(a.split(" ").filter((t) => t.length > 1));
  const setB = new Set(b.split(" ").filter((t) => t.length > 1));
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function computeChangedFields(
  incoming: NormalizedExternalScheme,
  existing: ExistingSchemeIndexEntry
): string[] {
  const changed: string[] = [];
  if (incoming.normalizedName !== existing.normalizedName) {
    changed.push("name");
  }
  if (
    canonicalizeUrl(incoming.provenance.sourceUrl) !==
    (existing.sourceUrl ? canonicalizeUrl(existing.sourceUrl) : "")
  ) {
    changed.push("sourceUrl");
  }
  if (incoming.provenance.contentHash !== existing.latestContentHash) {
    changed.push("contentHash");
  }
  return changed;
}

/**
 * Evaluates incoming normalized scheme against existing repository index using:
 * 1. External ID + sourceSystem matching
 * 2. Canonical source URL matching
 * 3. Normalized scheme name matching (exact or >= 0.85 token Jaccard within same jurisdiction)
 */
export function detectSchemeDuplicates(
  incoming: NormalizedExternalScheme,
  existingEntries: ExistingSchemeIndexEntry[]
): DuplicateDetectionReport {
  const candidates: DuplicateCandidateMatch[] = [];
  const incomingUrl = canonicalizeUrl(incoming.provenance.sourceUrl);
  const incomingNormName = normalizeSchemeName(
    incoming.name.en || incoming.name.mr
  );
  const incomingNormNameMr = incoming.name.mr
    ? normalizeSchemeName(incoming.name.mr)
    : "";

  for (const existing of existingEntries) {
    // 1. External ID exact match (highest confidence)
    if (
      existing.sourceSystem === incoming.sourceSystem &&
      existing.externalSchemeId &&
      existing.externalSchemeId === incoming.externalSchemeId
    ) {
      candidates.push({
        schemeId: existing.schemeId,
        slug: existing.slug,
        matchedBy: "EXTERNAL_ID",
        confidence: 1.0,
        existingVerificationState: existing.latestVerificationState ?? null,
        isImmutable: Boolean(existing.isImmutable),
      });
      continue;
    }

    // 2. Canonical source URL match
    if (existing.sourceUrl && canonicalizeUrl(existing.sourceUrl) === incomingUrl) {
      candidates.push({
        schemeId: existing.schemeId,
        slug: existing.slug,
        matchedBy: "SOURCE_URL",
        confidence: 0.98,
        existingVerificationState: existing.latestVerificationState ?? null,
        isImmutable: Boolean(existing.isImmutable),
      });
      continue;
    }

    // 3. Normalized scheme-name secondary match (jurisdiction-scoped)
    const sameJurisdiction =
      existing.level === incoming.jurisdiction.level &&
      (existing.stateCode ?? null) === (incoming.jurisdiction.stateCode ?? null);

    if (sameJurisdiction) {
      const simEn = tokenJaccardSimilarity(
        incomingNormName,
        existing.normalizedName
      );
      const simMr =
        incomingNormNameMr && existing.schemeNameMr
          ? tokenJaccardSimilarity(
              incomingNormNameMr,
              normalizeSchemeName(existing.schemeNameMr)
            )
          : 0;
      const bestSim = Math.max(simEn, simMr);

      if (incomingNormName === existing.normalizedName || bestSim >= 0.85) {
        candidates.push({
          schemeId: existing.schemeId,
          slug: existing.slug,
          matchedBy: "NORMALIZED_NAME",
          confidence: Number(
            (incomingNormName === existing.normalizedName ? 0.92 : bestSim).toFixed(2)
          ),
          existingVerificationState: existing.latestVerificationState ?? null,
          isImmutable: Boolean(existing.isImmutable),
        });
      }
    }
  }

  candidates.sort((a, b) => b.confidence - a.confidence);
  const primaryMatch = candidates[0] ?? null;

  if (!primaryMatch) {
    return {
      externalSchemeId: incoming.externalSchemeId,
      sourceSystem: incoming.sourceSystem,
      decision: "NEW_RECORD",
      primaryMatch: null,
      candidates: [],
      requiresNewVersion: false,
      changedFields: [],
      reason: "No existing external ID, source URL, or normalized name match found.",
    };
  }

  const matchedEntry = existingEntries.find(
    (e) => e.schemeId === primaryMatch.schemeId
  )!;

  if (
    (primaryMatch.matchedBy === "EXTERNAL_ID" ||
      primaryMatch.matchedBy === "SOURCE_URL") &&
    matchedEntry.latestContentHash &&
    matchedEntry.latestContentHash === incoming.provenance.contentHash
  ) {
    return {
      externalSchemeId: incoming.externalSchemeId,
      sourceSystem: incoming.sourceSystem,
      decision: "UNCHANGED_SKIP",
      primaryMatch,
      candidates,
      requiresNewVersion: false,
      changedFields: [],
      reason: `Matched by ${primaryMatch.matchedBy} with identical content hash; skipped idempotently.`,
    };
  }

  const changedFields = computeChangedFields(incoming, matchedEntry);

  if (primaryMatch.matchedBy === "NORMALIZED_NAME") {
    return {
      externalSchemeId: incoming.externalSchemeId,
      sourceSystem: incoming.sourceSystem,
      decision: "DUPLICATE_FLAGGED",
      primaryMatch,
      candidates,
      requiresNewVersion: Boolean(matchedEntry.isImmutable),
      changedFields,
      reason: `Potential duplicate matched by normalized name (${Math.round(primaryMatch.confidence * 100)}% similarity) against "${matchedEntry.slug}". Flagged for steward review.`,
    };
  }

  // Matched by EXTERNAL_ID or SOURCE_URL with changed content -> always create a new UNVERIFIED version, never overwrite!
  return {
    externalSchemeId: incoming.externalSchemeId,
    sourceSystem: incoming.sourceSystem,
    decision: "UPDATED_NEW_VERSION",
    primaryMatch,
    candidates,
    requiresNewVersion: true,
    changedFields,
    reason: `Matched by ${primaryMatch.matchedBy} with changed source content. A new UNVERIFIED draft version is required without modifying the published version.`,
  };
}
