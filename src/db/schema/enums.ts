import { pgEnum } from "drizzle-orm/pg-core";

export const stateTypeEnum = pgEnum("state_type", ["STATE", "UT"]);

export const coverageStatusEnum = pgEnum("coverage_status", [
  "NOT_STARTED",
  "INVENTORY_COMPLETE",
  "PARTIALLY_VERIFIED",
  "CORE_VERIFIED",
  "COMPREHENSIVELY_REVIEWED",
]);

export const schemeLevelEnum = pgEnum("scheme_level", [
  "CENTRAL",
  "STATE",
  "DISTRICT",
  "REGION",
]);

export const schemeStatusEnum = pgEnum("scheme_status", [
  "UPCOMING",
  "OPEN",
  "ONGOING",
  "CLOSED",
  "DISCONTINUED",
]);

export const verificationStateEnum = pgEnum("verification_state", [
  "UNVERIFIED",
  "UNDER_REVIEW",
  "VERIFIED",
  "STALE",
  "WITHDRAWN",
]);

export const translationReviewStateEnum = pgEnum("translation_review_state", [
  "DRAFT",
  "IN_REVIEW",
  "APPROVED",
]);

export const benefitTypeEnum = pgEnum("benefit_type", [
  "DIRECT_CASH",
  "SUBSIDY",
  "INSURANCE",
  "CREDIT_SUBVENTION",
  "INPUT_SUPPORT",
  "PENSION",
]);

export const ruleSeverityEnum = pgEnum("rule_severity", ["HARD", "SOFT"]);

export const documentRequirementEnum = pgEnum("document_requirement_type", [
  "REQUIRED",
  "CONDITIONAL",
  "OPTIONAL",
]);

export const applicationTrackEnum = pgEnum("application_track", [
  "ONLINE",
  "OFFLINE",
]);

export const sourceKindEnum = pgEnum("source_kind", [
  "GAZETTE",
  "GUIDELINE",
  "PORTAL",
  "CIRCULAR",
  "OPEN_DATA",
]);

export const linkHealthEnum = pgEnum("link_health", ["OK", "SLOW", "BROKEN"]);

export const triageStateEnum = pgEnum("triage_state", [
  "NEW",
  "ASSESSED",
  "ACTIONED",
  "IGNORED",
]);

export const citationEntityEnum = pgEnum("citation_entity_type", [
  "SCHEME_VERSION",
  "ELIGIBILITY_RULE",
  "BENEFIT_FORMULA",
  "DOCUMENT_REQUIREMENT",
  "FAQ",
]);

export const authProviderEnum = pgEnum("auth_provider", [
  "GOOGLE",
  "EMAIL_OTP",
  "MOBILE_OTP",
  "ADMIN_TOTP",
]);

export const otpChannelEnum = pgEnum("otp_channel", ["EMAIL", "SMS"]);

export const otpPurposeEnum = pgEnum("otp_purpose", [
  "LOGIN",
  "LINK_EMAIL",
  "LINK_MOBILE",
]);
