export type VerificationClassification =
  | "HIGH_CONFIDENCE"
  | "NEEDS_REVIEW"
  | "CONFLICT_DETECTED"
  | "OUTDATED"
  | "REJECTED";

export type VerifiableFieldName =
  | "schemeName"
  | "benefits"
  | "eligibility"
  | "documents"
  | "deadlines"
  | "applicationSteps"
  | "officialLinks"
  | "department";

export type FieldVerificationStatus =
  | "MATCHED"
  | "MISSING_UNKNOWN"
  | "CONFLICT"
  | "WEAK_EVIDENCE";

export interface FieldEvidenceRecord {
  fieldName: VerifiableFieldName;
  label: string;
  extractedValue: string | string[];
  sourceValue: string | string[];
  status: FieldVerificationStatus;
  sourceUrl: string;
  docRef: string;
  evidenceQuote: string;
  fieldScore: number;
}

export interface VerificationThresholds {
  highConfidenceMinScore: number;
  needsReviewMinScore: number;
  freshnessStaleDays: number;
  requireZeroCriticalConflicts: boolean;
  /**
   * Safety invariant: AI confidence scores and classifications NEVER
   * automatically mark any scheme VERIFIED or PUBLISHED_LIVE.
   */
  autoPublishForbidden: true;
}

export interface ConfidenceScoreBreakdown {
  overallScore: number;
  components: {
    officialSourceReliability: number; // 0..25
    completeness: number; // 0..25
    documentAgreement: number; // 0..25
    freshness: number; // 0..25
    conflictAndGapPenalty: number; // <= 0
  };
  reasons: string[];
  advisoryNotice: string;
}

export interface AutomatedVerificationReport {
  assessmentId: string;
  targetId: string;
  versionId?: string | null;
  externalSchemeId?: string | null;
  schemeName: string;
  jurisdictionLabel: string;
  classification: VerificationClassification;
  confidence: ConfidenceScoreBreakdown;
  aiSummary: string;
  fieldEvidence: FieldEvidenceRecord[];
  sourceUrls: string[];
  docRefs: string[];
  missingUnknownFields: VerifiableFieldName[];
  conflictsDetected: string[];
  outdatedReasons: string[];
  rejectedReasons: string[];
  readyForBatchHumanApproval: boolean;
  thresholdsUsed: VerificationThresholds;
  verifierMode: "AI_MODEL_ASSISTED" | "DOCUMENT_RULE_VERIFIER";
  assessedAt: string;
}

export interface AiExtractionSuggestion {
  schemeName?: string;
  benefits?: string[];
  eligibility?: string[];
  documents?: string[];
  deadlines?: string;
  applicationSteps?: string[];
  officialLinks?: string[];
  department?: string;
  evidenceQuotes?: Partial<Record<VerifiableFieldName, string>>;
  conflictNotes?: string[];
}
