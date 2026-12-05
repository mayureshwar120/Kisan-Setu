import type { VerificationClassification } from "./types";

export interface ClassificationBadgeMeta {
  classification: VerificationClassification;
  label: string;
  shortLabel: string;
  description: string;
  className: string;
}

const BADGE_MAP: Record<VerificationClassification, ClassificationBadgeMeta> = {
  HIGH_CONFIDENCE: {
    classification: "HIGH_CONFIDENCE",
    label: "HIGH CONFIDENCE — Ready for batch human approval",
    shortLabel: "HIGH CONFIDENCE",
    description:
      "Strong official source reliability, complete fields, document agreement, and fresh source data. Requires two-person human approval before publication.",
    className: "bg-status-success-soft text-status-success border border-status-success/30",
  },
  NEEDS_REVIEW: {
    classification: "NEEDS_REVIEW",
    label: "NEEDS REVIEW — Missing info or weak evidence",
    shortLabel: "NEEDS REVIEW",
    description:
      "One or more fields are marked UNKNOWN or lack direct source document evidence. Human verification needed.",
    className: "bg-brand-turmeric-soft text-[#7A4E00] border border-brand-turmeric/40",
  },
  CONFLICT_DETECTED: {
    classification: "CONFLICT_DETECTED",
    label: "CONFLICT DETECTED — Official sources disagree",
    shortLabel: "CONFLICT DETECTED",
    description:
      "Extracted values contradict the official source text, cross-portal domain, or Marathi authoritative wording.",
    className: "bg-brand-terracotta-soft text-brand-terracotta border border-brand-terracotta/40",
  },
  OUTDATED: {
    classification: "OUTDATED",
    label: "OUTDATED — Needs rechecking",
    shortLabel: "OUTDATED",
    description:
      "Source document age exceeds freshness threshold, expiry date has passed, or upstream source change alert is open.",
    className: "bg-amber-100 text-amber-900 border border-amber-300",
  },
  REJECTED: {
    classification: "REJECTED",
    label: "REJECTED — Invalid or unsupported info",
    shortLabel: "REJECTED",
    description:
      "Unofficial/non-HTTPS links, unsupported fabricated data, or failed structural source validation.",
    className: "bg-red-100 text-red-900 border border-red-300",
  },
};

export function getClassificationBadge(
  classification: VerificationClassification
): ClassificationBadgeMeta {
  return BADGE_MAP[classification];
}
