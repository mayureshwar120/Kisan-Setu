import { createHash } from "node:crypto";
import type {
  BenefitType,
  LocalizedString,
  SchemeLevel,
  SectorSlug,
} from "@/types/domain";
import type { ExternalSourceSystem } from "./errors";
export type {
  AcquisitionLifecycleStage,
  FieldExtractionItem,
  StructuredFieldExtraction,
} from "./extraction";
export { computeMissingExtractionFields } from "./extraction";
import type { StructuredFieldExtraction } from "./extraction";

export interface NormalizedEligibilityCriterion {
  label: LocalizedString;
  rawText: string;
  severity: "HARD" | "SOFT";
}

export interface NormalizedDocumentRequirement {
  name: LocalizedString;
  slugHint: string;
  requirement: "REQUIRED" | "CONDITIONAL" | "OPTIONAL";
  whyRequired: LocalizedString;
}

export interface NormalizedApplicationStep {
  position: number;
  track: "ONLINE" | "OFFLINE";
  title: LocalizedString;
  description: LocalizedString;
  portalUrl?: string;
}

export interface NormalizedFaqItem {
  question: LocalizedString;
  answer: LocalizedString;
}

export interface SourceProvenanceRecord {
  sourceSystem: ExternalSourceSystem;
  externalSchemeId: string;
  externalSlug?: string;
  sourceUrl: string;
  sourceTitle: string;
  publisher: string;
  sourceKind: "GAZETTE" | "GUIDELINE" | "PORTAL" | "CIRCULAR" | "OPEN_DATA";
  docRef?: string;
  apiVersion?: string;
  sourcePublishedAt: string | null;
  retrievedAt: string;
  importedAt: string;
  contentHash: string;
  allowlisted: boolean;
  authoritativeLanguage: "en" | "hi" | "mr";
  translationReviewRequired: boolean;
}

export interface NormalizedExternalScheme {
  sourceSystem: ExternalSourceSystem;
  externalSchemeId: string;
  proposedSlug: string;
  officialCode?: string;
  normalizedName: string;
  name: LocalizedString;
  departmentName: LocalizedString;
  officialDepartmentDomain: string;
  shortBenefit: LocalizedString;
  summary30Sec: LocalizedString;
  whoIsItFor: LocalizedString;
  benefitsDescription: LocalizedString;
  benefitsBreakdown: LocalizedString[];
  benefitType: BenefitType;
  maxBenefitInr: number;
  sectors: SectorSlug[];
  jurisdiction: {
    level: SchemeLevel | "REGION";
    stateCode?: string;
    districtCodes?: string[];
  };
  eligibilitySummary: LocalizedString;
  eligibilityCriteria: NormalizedEligibilityCriterion[];
  documents: NormalizedDocumentRequirement[];
  applicationSteps: NormalizedApplicationStep[];
  faqs: NormalizedFaqItem[];
  tags: string[];
  provenance: SourceProvenanceRecord;
  structuredExtraction?: StructuredFieldExtraction;
  rawPayload: Record<string, unknown>;
}

function sortJsonKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortJsonKeys);
  }
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const sorted: Record<string, unknown> = {};
    const keys = Object.keys(value as Record<string, unknown>).sort();
    for (const k of keys) {
      sorted[k] = sortJsonKeys((value as Record<string, unknown>)[k]);
    }
    return sorted;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value;
}

/**
 * Computes a deterministic SHA-256 hash over normalized canonical JSON for
 * idempotent import & source-change detection.
 */
export function computeContentHash(payload: unknown): string {
  const canonical = JSON.stringify(sortJsonKeys(payload));
  return createHash("sha256").update(canonical).digest("hex");
}
