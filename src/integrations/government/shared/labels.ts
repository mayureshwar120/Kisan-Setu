import type { VerificationState } from "@/types/domain";
import type { AcquisitionLifecycleStage } from "./provenance";

export interface VerificationBadgeMeta {
  label: string;
  className: string;
}

export function getAcquisitionLifecycleBadge(
  stage: AcquisitionLifecycleStage
): VerificationBadgeMeta {
  switch (stage) {
    case "SOURCE_DISCOVERED":
      return {
        label: "Official Source Discovered",
        className: "bg-surface-sand text-ink border border-surface-border",
      };
    case "IMPORTED_UNVERIFIED":
      return {
        label: "Imported — Not Verified",
        className: "bg-surface-muted text-ink-muted border border-surface-border",
      };
    case "UNDER_REVIEW":
      return {
        label: "Under Review",
        className: "bg-brand-turmeric-soft text-ink border border-brand-turmeric",
      };
    case "VERIFIED":
      return {
        label: "Verified (Ready to Publish)",
        className: "bg-brand-teal-soft text-brand-teal border border-brand-teal/30",
      };
    case "PUBLISHED":
      return {
        label: "Published Live",
        className:
          "bg-trust-verified-bg text-trust-verified-fg border border-trust-verified-border",
      };
  }
}

export function getAdminVerificationBadge(
  state: VerificationState | string
): VerificationBadgeMeta {
  switch (state) {
    case "UNVERIFIED":
      return {
        label: "Imported — Not Verified",
        className: "bg-surface-muted text-ink-muted border border-surface-border",
      };
    case "UNDER_REVIEW":
      return {
        label: "Under Review",
        className: "bg-brand-turmeric-soft text-ink border border-brand-turmeric",
      };
    case "VERIFIED":
      return {
        label: "Verified",
        className:
          "bg-trust-verified-bg text-trust-verified-fg border border-trust-verified-border",
      };
    case "STALE":
      return {
        label: "Stale",
        className:
          "bg-brand-terracotta-soft text-brand-terracotta border border-brand-terracotta",
      };
    case "WITHDRAWN":
      return {
        label: "Rejected",
        className:
          "bg-brand-terracotta-soft text-brand-terracotta border border-brand-terracotta",
      };
    default:
      return {
        label: state,
        className: "bg-surface-muted text-ink-muted border border-surface-border",
      };
  }
}
