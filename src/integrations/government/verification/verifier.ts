import { isAllowlistedOfficialUrl } from "@/config/allowlist";
import type { NormalizedExternalScheme } from "@/integrations/government/shared/provenance";
import type { SourceInventoryEntry } from "@/integrations/government/shared/source-inventory";
import type { Scheme } from "@/types/domain";
import { resolveVerificationThresholds } from "./config";
import type {
  AiExtractionSuggestion,
  AutomatedVerificationReport,
  FieldEvidenceRecord,
  VerifiableFieldName,
  VerificationClassification,
  VerificationThresholds,
} from "./types";

export interface VerificationInputBundle {
  targetId: string;
  versionId?: string | null;
  externalSchemeId?: string | null;
  schemeName: string;
  jurisdictionLabel: string;
  department: string;
  officialUrls: string[];
  docRefs: string[];
  sourceKinds: string[];
  publishedAt?: string | null;
  retrievedAt?: string | null;
  expiresAt?: string | null;
  isStaleState?: boolean;
  hasActiveSourceChangeAlert?: boolean;
  isDemoFixture?: boolean;
  benefits: string[];
  eligibility: string[];
  documents: string[];
  deadlines: string;
  applicationSteps: string[];
  maxBenefitInr?: number;
  rawSourceText: string;
  authoritativeLanguage?: "en" | "hi" | "mr";
  translationReviewRequired?: boolean;
  explicitConflicts?: string[];
  aiSuggestion?: AiExtractionSuggestion;
  verifierMode?: "AI_MODEL_ASSISTED" | "DOCUMENT_RULE_VERIFIER";
}

export interface VerifyOptions {
  thresholds?: Partial<Omit<VerificationThresholds, "autoPublishForbidden">>;
  now?: Date;
  aiSuggestion?: AiExtractionSuggestion;
  verifierMode?: "AI_MODEL_ASSISTED" | "DOCUMENT_RULE_VERIFIER";
}

const ADVISORY_NOTICE =
  "AI verification and confidence score (0-100) are advisory only. Human reviewer approval under two-person rules is required before any scheme becomes VERIFIED or PUBLISHED_LIVE.";

function isUnknownValue(value: string | string[] | undefined | null): boolean {
  if (!value) return true;
  if (Array.isArray(value)) {
    return (
      value.length === 0 ||
      value.every((v) => !v.trim() || v.trim().toUpperCase() === "UNKNOWN")
    );
  }
  const t = value.trim();
  return !t || t.toUpperCase() === "UNKNOWN";
}

function normalizeForMatch(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

function hasTextSupport(candidate: string, sourceText: string): boolean {
  if (isUnknownValue(candidate)) return false;
  const normalizedSource = normalizeForMatch(sourceText);
  if (!normalizedSource) return false;
  const words = normalizeForMatch(candidate)
    .split(/[^a-z0-9\u0900-\u097F]+/)
    .filter((w) => w.length >= 4);
  if (words.length === 0) return normalizedSource.includes(normalizeForMatch(candidate));
  const matchedWords = words.filter((w) => normalizedSource.includes(w));
  return matchedWords.length >= Math.min(2, words.length);
}

function daysBetween(olderIso: string, now: Date): number | null {
  const d = new Date(olderIso);
  if (Number.isNaN(d.getTime())) return null;
  return Math.floor((now.getTime() - d.getTime()) / 86_400_000);
}

function extractRupeeNumbers(text: string): number[] {
  const matches = text.match(/(?:rs\.?|inr|₹)\s*([0-9][0-9,]{3,})(?!\s*\/)/gi) ?? [];
  const nums: number[] = [];
  for (const m of matches) {
    const digits = m.replace(/[^0-9]/g, "");
    const val = Number.parseInt(digits, 10);
    if (Number.isFinite(val) && val > 0) nums.push(val);
  }
  return nums;
}

/**
 * Prevents AI hallucinations by discarding any AI-claimed field that is absent
 * from official source evidence, converting unsupported claims to UNKNOWN.
 */
export function applyAiExtractionWithGuardrails(
  bundle: VerificationInputBundle,
  suggestion: AiExtractionSuggestion
): {
  merged: VerificationInputBundle;
  guardrailConflicts: string[];
} {
  const guardrailConflicts: string[] = [...(suggestion.conflictNotes ?? [])];
  const merged: VerificationInputBundle = {
    ...bundle,
    benefits: [...bundle.benefits],
    eligibility: [...bundle.eligibility],
    documents: [...bundle.documents],
    applicationSteps: [...bundle.applicationSteps],
    officialUrls: [...bundle.officialUrls],
  };

  const mergeListIfSupported = (
    current: string[],
    suggested: string[] | undefined,
    fieldLabel: string
  ) => {
    if (!suggested || suggested.length === 0) return current;
    if (!isUnknownValue(current)) {
      const currentJoined = current.join(" ");
      for (const item of suggested) {
        if (
          !isUnknownValue(item) &&
          hasTextSupport(item, bundle.rawSourceText) &&
          !hasTextSupport(item, currentJoined) &&
          !current.includes(item)
        ) {
          current.push(item);
        }
      }
      return current;
    }
    const supported = suggested.filter(
      (item) => !isUnknownValue(item) && hasTextSupport(item, bundle.rawSourceText)
    );
    if (supported.length > 0) return supported;
    if (suggested.some((s) => !isUnknownValue(s))) {
      guardrailConflicts.push(
        `AI suggestion for ${fieldLabel} lacked verbatim support in source document and was reverted to UNKNOWN.`
      );
    }
    return current;
  };

  merged.benefits = mergeListIfSupported(merged.benefits, suggestion.benefits, "benefits");
  merged.eligibility = mergeListIfSupported(
    merged.eligibility,
    suggestion.eligibility,
    "eligibility"
  );
  merged.documents = mergeListIfSupported(merged.documents, suggestion.documents, "documents");
  merged.applicationSteps = mergeListIfSupported(
    merged.applicationSteps,
    suggestion.applicationSteps,
    "applicationSteps"
  );

  if (
    isUnknownValue(merged.deadlines) &&
    suggestion.deadlines &&
    !isUnknownValue(suggestion.deadlines)
  ) {
    if (hasTextSupport(suggestion.deadlines, bundle.rawSourceText)) {
      merged.deadlines = suggestion.deadlines;
    } else {
      guardrailConflicts.push(
        "AI deadline claim lacked direct official source evidence and was reverted to UNKNOWN."
      );
    }
  }

  if (suggestion.officialLinks) {
    for (const url of suggestion.officialLinks) {
      if (!isAllowlistedOfficialUrl(url).allowed) {
        guardrailConflicts.push(
          `AI suggested unofficial or non-HTTPS URL (${url}); rejected by allowlist guardrail.`
        );
      } else if (!merged.officialUrls.includes(url)) {
        merged.officialUrls.push(url);
      }
    }
  }

  if (
    suggestion.schemeName &&
    !isUnknownValue(suggestion.schemeName) &&
    !hasTextSupport(suggestion.schemeName, `${bundle.schemeName} ${bundle.rawSourceText}`)
  ) {
    guardrailConflicts.push(
      `AI scheme name ("${suggestion.schemeName}") conflicts with original record ("${bundle.schemeName}").`
    );
  }

  return { merged, guardrailConflicts };
}

function buildFieldRecord(input: {
  fieldName: VerifiableFieldName;
  label: string;
  value: string | string[];
  sourceUrl: string;
  docRef: string;
  rawSourceText: string;
  quoteOverride?: string;
  hasConflict?: boolean;
  isWeak?: boolean;
}): FieldEvidenceRecord {
  const missing = isUnknownValue(input.value);
  const valueOut = missing ? "UNKNOWN" : input.value;
  if (input.hasConflict) {
    return {
      fieldName: input.fieldName,
      label: input.label,
      extractedValue: valueOut,
      sourceValue: valueOut,
      status: "CONFLICT",
      sourceUrl: input.sourceUrl,
      docRef: input.docRef,
      evidenceQuote:
        input.quoteOverride ?? "Conflicting values found between extraction and official source text.",
      fieldScore: 0,
    };
  }
  if (missing) {
    return {
      fieldName: input.fieldName,
      label: input.label,
      extractedValue: "UNKNOWN",
      sourceValue: "UNKNOWN",
      status: "MISSING_UNKNOWN",
      sourceUrl: input.sourceUrl,
      docRef: input.docRef,
      evidenceQuote: "Not documented in retrieved source text; marked UNKNOWN.",
      fieldScore: 0,
    };
  }
  if (input.isWeak) {
    return {
      fieldName: input.fieldName,
      label: input.label,
      extractedValue: valueOut,
      sourceValue: valueOut,
      status: "WEAK_EVIDENCE",
      sourceUrl: input.sourceUrl,
      docRef: input.docRef,
      evidenceQuote:
        input.quoteOverride ??
        "Present as draft/unreviewed text; direct primary source clause not yet confirmed.",
      fieldScore: 55,
    };
  }
  const previewText = Array.isArray(valueOut) ? valueOut[0] ?? "" : valueOut;
  const snippet =
    input.quoteOverride ??
    (previewText.length > 160 ? `${previewText.slice(0, 157)}...` : previewText);

  return {
    fieldName: input.fieldName,
    label: input.label,
    extractedValue: valueOut,
    sourceValue: valueOut,
    status: "MATCHED",
    sourceUrl: input.sourceUrl,
    docRef: input.docRef,
    evidenceQuote: snippet,
    fieldScore: 100,
  };
}

/**
 * Core Stage 7 verifier computing confidence (0-100), field-level evidence,
 * conflict/outdated/rejected checks, and classification from normalized inputs.
 */
export function assessVerificationBundle(
  rawBundle: VerificationInputBundle,
  options: VerifyOptions = {}
): AutomatedVerificationReport {
  const now = options.now ?? new Date();
  const thresholds = resolveVerificationThresholds(options.thresholds);
  const aiResult =
    options.aiSuggestion ?? rawBundle.aiSuggestion
      ? applyAiExtractionWithGuardrails(
          rawBundle,
          (options.aiSuggestion ?? rawBundle.aiSuggestion)!
        )
      : { merged: rawBundle, guardrailConflicts: [] };

  const b = aiResult.merged;
  const conflictsDetected: string[] = [
    ...(b.explicitConflicts ?? []),
    ...aiResult.guardrailConflicts,
  ];
  const outdatedReasons: string[] = [];
  const rejectedReasons: string[] = [];
  const reasons: string[] = [];

  // 1. Official Source Reliability (0..25)
  const uniqueUrls = Array.from(new Set(b.officialUrls.filter((u) => u.trim())));
  const allowChecks = uniqueUrls.map((u) => ({ url: u, ...isAllowlistedOfficialUrl(u) }));
  const validUrls = allowChecks.filter((c) => c.allowed);
  const invalidUrls = allowChecks.filter((c) => !c.allowed);

  if (uniqueUrls.length === 0) {
    rejectedReasons.push("No official government URL provided.");
  } else if (invalidUrls.length > 0) {
    rejectedReasons.push(
      `Unofficial or non-HTTPS link(s) detected: ${invalidUrls.map((i) => i.url).join(", ")}.`
    );
  }

  let officialSourceReliability = 0;
  if (uniqueUrls.length > 0 && invalidUrls.length === 0) {
    officialSourceReliability += 15;
    const hasHighTierDoc = b.sourceKinds.some(
      (k) => k === "GAZETTE" || k === "GUIDELINE" || k === "CIRCULAR"
    );
    const hasDocRef = b.docRefs.some((d) => !isUnknownValue(d));
    if (hasHighTierDoc && hasDocRef) {
      officialSourceReliability += 10;
      reasons.push("Official .gov.in/.nic.in HTTPS portal backed by formal gazette/guideline ref (+25/25).");
    } else if (hasHighTierDoc || hasDocRef) {
      officialSourceReliability += 8;
      reasons.push("Allowlisted official HTTPS source with supporting portal/document ref (+23/25).");
    } else {
      officialSourceReliability += 5;
      reasons.push("Allowlisted HTTPS portal present, formal docRef missing/UNKNOWN (+20/25).");
    }
  } else {
    reasons.push("Failed official source reliability check due to missing or non-allowlisted URLs (+0/25).");
  }

  // Check conflicting monetary values between maxBenefitInr and source text
  if (b.maxBenefitInr && b.maxBenefitInr > 0) {
    const sourceAmounts = extractRupeeNumbers(b.rawSourceText);
    if (
      sourceAmounts.length > 0 &&
      !sourceAmounts.includes(b.maxBenefitInr) &&
      !sourceAmounts.some(
        (amt) => Math.abs(amt - b.maxBenefitInr!) / Math.max(amt, b.maxBenefitInr!) <= 0.15
      )
    ) {
      conflictsDetected.push(
        `Benefit figure conflict: extracted ₹${b.maxBenefitInr.toLocaleString("en-IN")} disagrees with source text amounts (${sourceAmounts.map((n) => `₹${n.toLocaleString("en-IN")}`).join(", ")}).`
      );
    }
  }

  if (isUnknownValue(b.schemeName)) {
    rejectedReasons.push("Scheme title is missing or empty.");
  }

  const primaryUrl = validUrls[0]?.url ?? uniqueUrls[0] ?? "UNKNOWN";
  const primaryDocRef = b.docRefs.find((d) => !isUnknownValue(d)) ?? "UNKNOWN";
  const weakDraft = Boolean(b.isDemoFixture);

  // 2. Field-Level Extraction & Evidence Comparison
  const fieldEvidence: FieldEvidenceRecord[] = [
    buildFieldRecord({
      fieldName: "schemeName",
      label: "Scheme Name",
      value: b.schemeName,
      sourceUrl: primaryUrl,
      docRef: primaryDocRef,
      rawSourceText: b.rawSourceText,
      quoteOverride: options.aiSuggestion?.evidenceQuotes?.schemeName,
      isWeak: weakDraft,
    }),
    buildFieldRecord({
      fieldName: "benefits",
      label: "Benefits & Subsidy",
      value: b.benefits,
      sourceUrl: primaryUrl,
      docRef: primaryDocRef,
      rawSourceText: b.rawSourceText,
      quoteOverride: options.aiSuggestion?.evidenceQuotes?.benefits,
      hasConflict: conflictsDetected.some((c) => c.toLowerCase().includes("benefit")),
      isWeak: weakDraft,
    }),
    buildFieldRecord({
      fieldName: "eligibility",
      label: "Eligibility Criteria",
      value: b.eligibility,
      sourceUrl: primaryUrl,
      docRef: primaryDocRef,
      rawSourceText: b.rawSourceText,
      quoteOverride: options.aiSuggestion?.evidenceQuotes?.eligibility,
      isWeak: weakDraft,
    }),
    buildFieldRecord({
      fieldName: "documents",
      label: "Required Documents",
      value: b.documents,
      sourceUrl: primaryUrl,
      docRef: primaryDocRef,
      rawSourceText: b.rawSourceText,
      quoteOverride: options.aiSuggestion?.evidenceQuotes?.documents,
      isWeak: weakDraft,
    }),
    buildFieldRecord({
      fieldName: "deadlines",
      label: "Application Deadlines",
      value: b.deadlines,
      sourceUrl: primaryUrl,
      docRef: primaryDocRef,
      rawSourceText: b.rawSourceText,
      quoteOverride: options.aiSuggestion?.evidenceQuotes?.deadlines,
    }),
    buildFieldRecord({
      fieldName: "applicationSteps",
      label: "Application Procedure",
      value: b.applicationSteps,
      sourceUrl: primaryUrl,
      docRef: primaryDocRef,
      rawSourceText: b.rawSourceText,
      quoteOverride: options.aiSuggestion?.evidenceQuotes?.applicationSteps,
      isWeak: weakDraft,
    }),
    buildFieldRecord({
      fieldName: "officialLinks",
      label: "Official Links",
      value: validUrls.length > 0 ? validUrls.map((v) => v.url) : "UNKNOWN",
      sourceUrl: primaryUrl,
      docRef: primaryDocRef,
      rawSourceText: b.rawSourceText,
      hasConflict: invalidUrls.length > 0 && validUrls.length > 0,
    }),
    buildFieldRecord({
      fieldName: "department",
      label: "Ministry / Department",
      value: b.department,
      sourceUrl: primaryUrl,
      docRef: primaryDocRef,
      rawSourceText: b.rawSourceText,
      quoteOverride: options.aiSuggestion?.evidenceQuotes?.department,
      isWeak: weakDraft,
    }),
  ];

  const missingUnknownFields = fieldEvidence
    .filter((f) => f.status === "MISSING_UNKNOWN")
    .map((f) => f.fieldName);

  const matchedCount = fieldEvidence.filter((f) => f.status === "MATCHED").length;
  const weakCount = fieldEvidence.filter((f) => f.status === "WEAK_EVIDENCE").length;

  const completeness = Math.round(((matchedCount + weakCount * 0.5) / 8) * 25);
  reasons.push(
    `Completeness: ${matchedCount}/8 verified fields${weakCount > 0 ? `, ${weakCount} weak draft` : ""}${missingUnknownFields.length > 0 ? `, ${missingUnknownFields.length} UNKNOWN (${missingUnknownFields.join(", ")})` : ""} (+${completeness}/25).`
  );

  // 3. Document Agreement (0..25)
  let documentAgreement = 0;
  if (rejectedReasons.length === 0) {
    const supportedFields = fieldEvidence.filter((f) => {
      if (f.status !== "MATCHED") return false;
      if (f.fieldName === "officialLinks") return true;
      const sample = Array.isArray(f.extractedValue)
        ? f.extractedValue[0] ?? ""
        : f.extractedValue;
      return hasTextSupport(sample, b.rawSourceText);
    }).length;
    const baseAgreement =
      matchedCount === 0
        ? 0
        : Math.round((supportedFields / Math.max(1, matchedCount)) * 25);
    documentAgreement = weakDraft ? Math.min(12, baseAgreement) : baseAgreement;
    if (conflictsDetected.length > 0) {
      documentAgreement = Math.max(0, documentAgreement - 12);
    }
  }
  reasons.push(
    `Document agreement: ${conflictsDetected.length === 0 ? "consistent with source material" : `${conflictsDetected.length} conflict(s) detected`} (+${documentAgreement}/25).`
  );

  // 4. Freshness (0..25)
  let freshness = 15;
  if (b.isStaleState) {
    outdatedReasons.push("Scheme version is marked STALE and requires re-verification.");
  }
  if (b.hasActiveSourceChangeAlert) {
    outdatedReasons.push("Upstream government source change alert awaits rechecking.");
  }
  if (b.expiresAt) {
    const expAge = daysBetween(b.expiresAt, now);
    if (expAge !== null && expAge > 0) {
      outdatedReasons.push(`Verification expiry passed (${b.expiresAt.slice(0, 10)}).`);
    }
  }
  const referenceDate = b.retrievedAt ?? b.publishedAt;
  if (referenceDate && !isUnknownValue(referenceDate)) {
    const ageDays = daysBetween(referenceDate, now);
    if (ageDays !== null) {
      if (ageDays > thresholds.freshnessStaleDays) {
        outdatedReasons.push(
          `Source age (${ageDays} days) exceeds configured ${thresholds.freshnessStaleDays}-day freshness threshold.`
        );
        freshness = 6;
      } else if (ageDays <= 60) {
        freshness = outdatedReasons.length > 0 ? 8 : 25;
      } else {
        freshness = outdatedReasons.length > 0 ? 8 : 20;
      }
    }
  } else {
    freshness = outdatedReasons.length > 0 ? 6 : 14;
    reasons.push("Source publication/retrieval date partially UNKNOWN (+14/25 freshness).");
  }
  if (outdatedReasons.length > 0) {
    freshness = Math.min(freshness, 8);
    reasons.push(`Freshness penalty applied: ${outdatedReasons.join(" ")} (${freshness}/25).`);
  } else if (referenceDate && !isUnknownValue(referenceDate)) {
    reasons.push(`Document freshness verified within ${thresholds.freshnessStaleDays}-day window (+${freshness}/25).`);
  }

  // 5. Penalties
  let conflictAndGapPenalty = 0;
  if (conflictsDetected.length > 0) {
    conflictAndGapPenalty -= Math.min(35, conflictsDetected.length * 20);
  }
  if (rejectedReasons.length > 0) {
    conflictAndGapPenalty -= 30;
  }
  const missingCritical = (["benefits", "eligibility", "officialLinks"] as VerifiableFieldName[]).filter(
    (k) => missingUnknownFields.includes(k)
  );
  if (missingCritical.length > 0) {
    conflictAndGapPenalty -= missingCritical.length * 5;
    reasons.push(
      `Critical field gap deduction for UNKNOWN: ${missingCritical.join(", ")} (-${missingCritical.length * 5}).`
    );
  }
  if (b.isDemoFixture) {
    conflictAndGapPenalty -= 15;
    reasons.push("Marked as unreviewed development fixture (-15).");
  }

  const rawScore =
    officialSourceReliability +
    completeness +
    documentAgreement +
    freshness +
    conflictAndGapPenalty;
  const overallScore = Math.max(0, Math.min(100, Math.round(rawScore)));

  // 6. Classification using configurable thresholds (strict precedence)
  let classification: VerificationClassification;
  if (
    rejectedReasons.length > 0 ||
    (overallScore < thresholds.needsReviewMinScore &&
      (uniqueUrls.length === 0 || matchedCount + weakCount <= 1))
  ) {
    classification = "REJECTED";
  } else if (conflictsDetected.length > 0) {
    classification = "CONFLICT_DETECTED";
  } else if (outdatedReasons.length > 0) {
    classification = "OUTDATED";
  } else if (
    overallScore >= thresholds.highConfidenceMinScore &&
    missingCritical.length === 0 &&
    !weakDraft &&
    (!thresholds.requireZeroCriticalConflicts || conflictsDetected.length === 0)
  ) {
    classification = "HIGH_CONFIDENCE";
  } else {
    classification = "NEEDS_REVIEW";
  }

  const summaryParts: string[] = [];
  if (classification === "HIGH_CONFIDENCE") {
    summaryParts.push(
      `Official ${validUrls[0]?.hostname ?? "government"} source confirmed across ${matchedCount}/8 fields (score ${overallScore}/100).`
    );
    if (missingUnknownFields.length > 0) {
      summaryParts.push(
        `Non-blocking UNKNOWN fields: ${missingUnknownFields.join(", ")}.`
      );
    }
    summaryParts.push("Ready for batch human approval.");
  } else if (classification === "NEEDS_REVIEW") {
    summaryParts.push(
      `Score ${overallScore}/100 with ${missingUnknownFields.length} UNKNOWN field(s)${weakDraft ? " and unreviewed draft text" : ""}.`
    );
    if (missingUnknownFields.length > 0) {
      summaryParts.push(`Verify missing details: ${missingUnknownFields.join(", ")}.`);
    }
  } else if (classification === "CONFLICT_DETECTED") {
    summaryParts.push(`Conflict(s) detected: ${conflictsDetected[0]}`);
  } else if (classification === "OUTDATED") {
    summaryParts.push(`Outdated trigger: ${outdatedReasons[0]}`);
  } else {
    summaryParts.push(
      `Rejected: ${rejectedReasons[0] ?? "Insufficient official evidence."}`
    );
  }

  if (b.translationReviewRequired && b.authoritativeLanguage === "mr") {
    summaryParts.push(
      "Authoritative Marathi text preserved; bilingual EN/HI translation review pending."
    );
  }

  return {
    assessmentId: `asmt-${b.targetId}`,
    targetId: b.targetId,
    versionId: b.versionId ?? null,
    externalSchemeId: b.externalSchemeId ?? null,
    schemeName: b.schemeName,
    jurisdictionLabel: b.jurisdictionLabel,
    classification,
    confidence: {
      overallScore,
      components: {
        officialSourceReliability,
        completeness,
        documentAgreement,
        freshness,
        conflictAndGapPenalty,
      },
      reasons,
      advisoryNotice: ADVISORY_NOTICE,
    },
    aiSummary: summaryParts.join(" "),
    fieldEvidence,
    sourceUrls: uniqueUrls,
    docRefs: Array.from(new Set(b.docRefs.filter((d) => !isUnknownValue(d)))),
    missingUnknownFields,
    conflictsDetected,
    outdatedReasons,
    rejectedReasons,
    readyForBatchHumanApproval: classification === "HIGH_CONFIDENCE",
    thresholdsUsed: thresholds,
    verifierMode: options.verifierMode ?? b.verifierMode ?? "DOCUMENT_RULE_VERIFIER",
    assessedAt: now.toISOString(),
  };
}

/**
 * Adapts a normalized external import record (`MYSCHEME` / `MAHARASHTRA_GR`)
 * into the Stage 7 verification pipeline.
 */
export function verifyNormalizedScheme(
  normalized: NormalizedExternalScheme,
  options: VerifyOptions = {}
): AutomatedVerificationReport {
  const ext = normalized.structuredExtraction;
  const rawPayloadStr = JSON.stringify(normalized.rawPayload ?? {});
  const sourceDocText = [
    normalized.name.en,
    normalized.name.mr,
    normalized.shortBenefit.en,
    normalized.summary30Sec.mr,
    normalized.benefitsDescription.en,
    normalized.eligibilitySummary.en,
    ext?.detailedDescription.isUnknown ? "" : String(ext?.detailedDescription.value ?? ""),
    rawPayloadStr,
  ].join(" ");

  const toArray = (v: string | string[] | undefined): string[] =>
    !v || isUnknownValue(v) ? [] : Array.isArray(v) ? v : [v];

  const bundle: VerificationInputBundle = {
    targetId: normalized.externalSchemeId,
    externalSchemeId: normalized.externalSchemeId,
    schemeName: normalized.name.en,
    jurisdictionLabel:
      normalized.jurisdiction.level === "STATE"
        ? `State (${normalized.jurisdiction.stateCode ?? "MH"})`
        : "Central",
    department: normalized.departmentName.en,
    officialUrls: [normalized.provenance.sourceUrl],
    docRefs: normalized.provenance.docRef ? [normalized.provenance.docRef] : [],
    sourceKinds: [normalized.provenance.sourceKind],
    publishedAt: normalized.provenance.sourcePublishedAt,
    retrievedAt: normalized.provenance.retrievedAt,
    benefits: ext
      ? toArray(ext.benefits.value)
      : normalized.benefitsBreakdown.map((b) => b.en),
    eligibility: ext
      ? toArray(ext.eligibilityCriteria.value)
      : normalized.eligibilityCriteria.map((c) => c.label.en),
    documents: ext
      ? toArray(ext.requiredDocuments.value)
      : normalized.documents.map((d) => d.name.en),
    deadlines: ext ? String(ext.applicationDeadlines.value) : "UNKNOWN",
    applicationSteps: ext
      ? toArray(ext.applicationProcedure.value)
      : normalized.applicationSteps.map((s) => s.title.en),
    maxBenefitInr: normalized.maxBenefitInr,
    rawSourceText: sourceDocText,
    authoritativeLanguage: normalized.provenance.authoritativeLanguage,
    translationReviewRequired: normalized.provenance.translationReviewRequired,
  };

  return assessVerificationBundle(bundle, options);
}

/**
 * Adapts an existing KisanSetu `Scheme` record from the review queue into
 * the Stage 7 verification pipeline.
 */
export function verifyDomainScheme(
  scheme: Scheme,
  options: VerifyOptions & { hasActiveSourceChangeAlert?: boolean } = {}
): AutomatedVerificationReport {
  const sourceUrls = [
    scheme.officialPortalUrl,
    ...scheme.trust.sources.map((s) => s.url),
  ];
  const docRefs = scheme.trust.sources
    .map((s) => s.docRef ?? "")
    .filter(Boolean);
  const sourceKinds = scheme.trust.sources.map((s) => s.kind);
  const latestRetrieved =
    scheme.trust.sources.map((s) => s.retrievedAt).sort().slice(-1)[0] ?? null;

  const sourceText = [
    scheme.name.en,
    scheme.name.mr,
    scheme.shortBenefit.en,
    scheme.summary30Sec.en,
    scheme.whoIsItFor.en,
    scheme.department.en,
    ...scheme.benefitsBreakdown.map((b) => b.en),
    ...scheme.rules.map((r) => r.label.en),
    ...scheme.documents.map((d) => d.documentId),
    ...scheme.applicationSteps.map((s) => `${s.title.en} ${s.description.en}`),
    ...scheme.trust.sources.map((s) => `${s.title} ${s.locator ?? ""}`),
  ].join(" ");

  const bundle: VerificationInputBundle = {
    targetId: scheme.id,
    versionId: scheme.id,
    externalSchemeId: scheme.officialCode,
    schemeName: scheme.name.en,
    jurisdictionLabel:
      scheme.level === "CENTRAL"
        ? "Central"
        : `State (${scheme.stateCode ?? "MH"})`,
    department: scheme.department.en,
    officialUrls: sourceUrls,
    docRefs,
    sourceKinds,
    retrievedAt: latestRetrieved,
    expiresAt: scheme.trust.expiresAt ?? null,
    isStaleState: scheme.trust.verificationState === "STALE",
    hasActiveSourceChangeAlert: options.hasActiveSourceChangeAlert,
    isDemoFixture: Boolean(scheme.isDemoFixture),
    benefits: [
      scheme.shortBenefit.en,
      ...scheme.benefitsBreakdown.map((b) => b.en),
    ].filter((t) => !t.startsWith("FIXTURE — NOT REAL")),
    eligibility: scheme.rules.map((r) => r.label.en),
    documents: scheme.documents.map((d) => d.documentId),
    deadlines: scheme.deadline ?? "UNKNOWN",
    applicationSteps: scheme.applicationSteps.map((s) => s.title.en),
    maxBenefitInr: scheme.maxBenefitInr,
    rawSourceText: sourceText,
  };

  return assessVerificationBundle(bundle, options);
}

/**
 * Adapts a Stage 6 `OFFICIAL_SOURCE_INVENTORY` item into the Stage 7 verifier.
 */
export function verifySourceInventoryEntry(
  entry: SourceInventoryEntry,
  options: VerifyOptions = {}
): AutomatedVerificationReport {
  const ext = entry.extraction;
  const toList = (v: string | string[]) =>
    isUnknownValue(v) ? [] : Array.isArray(v) ? v : [v];

  const sourceUrls = [
    entry.officialSchemeUrl,
    ...(entry.officialGuidelineUrl !== "UNKNOWN" ? [entry.officialGuidelineUrl] : []),
  ];

  const sourceText = [
    entry.schemeName.en,
    entry.schemeName.mr ?? "",
    entry.responsibleMinistryOrDepartment,
    String(ext.shortDescription.value),
    ...(Array.isArray(ext.benefits.value) ? ext.benefits.value : [ext.benefits.value]),
    ...(Array.isArray(ext.eligibilityCriteria.value)
      ? ext.eligibilityCriteria.value
      : [ext.eligibilityCriteria.value]),
  ].join(" ");

  return assessVerificationBundle(
    {
      targetId: entry.id,
      externalSchemeId: entry.externalSchemeIdHint,
      schemeName: entry.schemeName.en,
      jurisdictionLabel:
        entry.jurisdiction === "CENTRAL" ? "Central" : "Maharashtra",
      department: entry.responsibleMinistryOrDepartment,
      officialUrls: sourceUrls,
      docRefs:
        entry.officialGuidelineUrl !== "UNKNOWN"
          ? [entry.sourceDocumentType]
          : [],
      sourceKinds: [entry.sourceDocumentType],
      publishedAt: entry.publicationDate === "UNKNOWN" ? null : entry.publicationDate,
      retrievedAt: entry.retrievalDate,
      benefits: toList(ext.benefits.value),
      eligibility: toList(ext.eligibilityCriteria.value),
      documents: toList(ext.requiredDocuments.value),
      deadlines: String(ext.applicationDeadlines.value),
      applicationSteps: toList(ext.applicationProcedure.value),
      rawSourceText: sourceText,
      authoritativeLanguage: entry.sourceLanguage.startsWith("mr") ? "mr" : "en",
      translationReviewRequired: entry.translationStatus.enStatus !== "REVIEWED",
    },
    options
  );
}
