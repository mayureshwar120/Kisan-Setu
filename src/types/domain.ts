export type LocaleCode = "en" | "hi" | "mr";

export type LocalizedString = {
  en: string;
  hi: string;
  mr: string;
  hiReviewed?: boolean;
  mrReviewed?: boolean;
};

export type TrustClass =
  | "VERIFIED"
  | "PRELIMINARY"
  | "ESTIMATE"
  | "SELF_REPORTED"
  | "LIVE_CONFIRMED";

export type VerificationState =
  | "UNVERIFIED"
  | "UNDER_REVIEW"
  | "VERIFIED"
  | "STALE"
  | "WITHDRAWN";

export type SchemeLevel = "CENTRAL" | "STATE" | "DISTRICT";

export type SchemeStatus = "OPEN" | "ONGOING" | "UPCOMING" | "CLOSED" | "DISCONTINUED";

export type SectorSlug =
  | "income-support"
  | "crop-insurance"
  | "irrigation"
  | "mechanization"
  | "credit-finance"
  | "horticulture"
  | "soil-inputs"
  | "animal-husbandry"
  | "renewable-energy"
  | "organic-farming"
  | "marketing-storage"
  | "disaster-relief";

export type BenefitType =
  | "DIRECT_CASH"
  | "SUBSIDY"
  | "INSURANCE"
  | "CREDIT_SUBVENTION"
  | "INPUT_SUPPORT"
  | "PENSION";

export type FarmerType =
  | "MARGINAL"
  | "SMALL"
  | "MEDIUM_LARGE"
  | "TENANT"
  | "WOMAN_FARMER"
  | "ALLIED_PRODUCER"
  | "FPO_SHG";

export type TenureType = "OWNER" | "JOINT_FAMILY" | "TENANT_SHARECROPPER" | "ALLIED_ONLY";

export type LandRange = "LANDLESS" | "UP_TO_2_ACRES" | "2_TO_5_ACRES" | "5_TO_10_ACRES" | "ABOVE_10_ACRES";

export type SocialCategory = "GENERAL" | "OBC" | "SC" | "ST" | "PREFER_NOT_TO_SAY";

export type GenderOption = "MALE" | "FEMALE" | "OTHER" | "PREFER_NOT_TO_SAY";

export type AgeBand = "UNDER_18" | "18_TO_40" | "41_TO_60" | "ABOVE_60";

export type BankStatus = "YES_AADHAAR_SEEDED" | "YES_NOT_SEEDED" | "NO" | "UNSURE";

export type IncomeBand = "BELOW_1L" | "1L_TO_2L" | "2L_TO_5L" | "ABOVE_5L" | "PREFER_NOT_TO_SAY";

export interface SourceCitation {
  id: string;
  title: string;
  publisher: string;
  kind: "GAZETTE" | "GUIDELINE" | "PORTAL" | "CIRCULAR" | "OPEN_DATA";
  url: string;
  docRef?: string;
  retrievedAt: string;
  locator?: string;
}

export interface TrustEnvelope {
  class: TrustClass;
  verificationState: VerificationState;
  verifiedAt?: string;
  expiresAt?: string;
  sources: SourceCitation[];
  schemeVersion?: string;
  rulesetVersion?: string;
  fetchedAt?: string;
  isGovernmentConfirmed?: boolean;
  disclaimer?: string;
}

export type RuleField =
  | "stateCode"
  | "districtCode"
  | "farmerType"
  | "tenure"
  | "landRange"
  | "activities"
  | "socialCategory"
  | "gender"
  | "ageBand"
  | "bankStatus"
  | "incomeBand";

export type RuleOperator = "IN" | "NOT_IN" | "EQ" | "NEQ" | "INCLUDES_ANY";

export interface EligibilityRule {
  id: string;
  field: RuleField;
  operator: RuleOperator;
  value: string[];
  severity: "HARD" | "SOFT";
  label: LocalizedString;
  fixHint?: LocalizedString;
  citationId: string;
}

export interface BenefitFormula {
  id: string;
  type: "FIXED_ANNUAL" | "PERCENT_SUBSIDY" | "PER_ACRE_PREMIUM";
  description: LocalizedString;
  formulaText: string;
  ratePercent?: number;
  maxCeilingInr?: number;
  fixedAmountInr?: number;
  unitCostDefaultInr?: number;
  installments?: string;
  cashflowNote: LocalizedString;
  rateDate: string;
  sourceRef: string;
}

export interface DocumentType {
  id: string;
  slug: string;
  name: LocalizedString;
  description: LocalizedString;
  whereToGet: LocalizedString;
  typicalTime: string;
  typicalCost: string;
  validity: string;
  commonMistakes: LocalizedString[];
  iconName: string;
}

export interface SchemeDocumentRequirement {
  documentId: string;
  requirement: "REQUIRED" | "CONDITIONAL" | "OPTIONAL";
  whyRequired: LocalizedString;
  conditionNote?: LocalizedString;
}

export interface ApplicationStep {
  position: number;
  track: "ONLINE" | "OFFLINE";
  title: LocalizedString;
  description: LocalizedString;
  portalUrl?: string;
  officeHint?: LocalizedString;
}

export interface SchemeFaq {
  id: string;
  question: LocalizedString;
  answer: LocalizedString;
  sourceId: string;
}

export interface SchemeVersionRecord {
  versionNo: string;
  effectiveFrom: string;
  changeNote: LocalizedString;
  createdBy: string;
  reviewedBy: string;
  approvedAt: string;
}

export interface Scheme {
  id: string;
  slug: string;
  officialCode?: string;
  name: LocalizedString;
  shortBenefit: LocalizedString;
  summary30Sec: LocalizedString;
  whoIsItFor: LocalizedString;
  level: SchemeLevel;
  stateCode?: string;
  districtCodes?: string[];
  department: LocalizedString;
  sectors: SectorSlug[];
  benefitType: BenefitType;
  targetFarmerTypes: FarmerType[];
  status: SchemeStatus;
  deadline?: string;
  nextCycleHint?: LocalizedString;
  maxBenefitInr: number;
  officialPortalUrl: string;
  officialDomain: string;
  trust: TrustEnvelope;
  createdBy: string;
  reviewedBy?: string;
  isDemoFixture?: boolean;
  isDemoSample?: boolean;
  rules: EligibilityRule[];
  alternativeAdviceForExcluded?: LocalizedString;
  benefitFormula?: BenefitFormula;
  benefitsBreakdown: LocalizedString[];
  documents: SchemeDocumentRequirement[];
  applicationSteps: ApplicationStep[];
  facilitationCenters?: {
    name: string;
    type: "CSC" | "KVK" | "BLOCK_OFFICE";
    address: string;
    helpline?: string;
    verifiedAt: string;
  }[];
  faqs: SchemeFaq[];
  versions: SchemeVersionRecord[];
  tags: string[]; // includes Hindi/Marathi transliterations like "kisan samman", "kapus anudan"
}

export type EligibilityOutcome =
  | "LIKELY"
  | "MAYBE"
  | "ALMOST"
  | "NOT_ELIGIBLE"
  | "CANNOT_TELL";

export interface RuleEvaluationItem {
  ruleId: string;
  status: "PASSED" | "FAILED" | "UNKNOWN";
  severity: "HARD" | "SOFT";
  label: LocalizedString;
  fixHint?: LocalizedString;
}

export interface FarmerWizardProfile {
  name?: string;
  stateCode?: string;
  districtCode?: string;
  farmerType?: FarmerType;
  tenure?: TenureType;
  landRange?: LandRange;
  activities: string[];
  socialCategory?: SocialCategory;
  gender?: GenderOption;
  ageBand?: AgeBand;
  bankStatus?: BankStatus;
  incomeBand?: IncomeBand;
}

export interface SchemeEligibilityResult {
  scheme: Scheme;
  outcome: EligibilityOutcome;
  reasons: RuleEvaluationItem[];
  missingFields: { field: RuleField; whyItMatters: string }[];
  estimatedBenefit?: {
    min: number;
    max: number;
    assumptions: string[];
    formulaText: string;
  };
  nextStepLabel: string;
  rulesetVersion: string;
  evaluationTrust?: TrustEnvelope;
}

export type DocumentCheckStatus = "HAVE" | "NEED" | "APPLIED";

export type ApplicationStage =
  | "SCHEDULED"
  | "APPLIED"
  | "UNDER_PROCESS"
  | "APPROVED"
  | "REJECTED"
  | "COMPLETED";

export interface ApplicationEvent {
  id: string;
  fromStage?: ApplicationStage;
  toStage: ApplicationStage;
  note: string;
  createdAt: string;
}

export interface TrackedApplication {
  id: string;
  schemeId: string;
  schemeSlug: string;
  schemeName: LocalizedString;
  stage: ApplicationStage;
  referenceNo?: string;
  appliedOn?: string;
  nextAction: string;
  notes?: string;
  rejectionReason?: string;
  proofAttachmentName?: string;
  events: ApplicationEvent[];
  updatedAt: string;
}

export interface FarmerReminder {
  id: string;
  title: string;
  schemeId?: string;
  schemeName?: string;
  dueDate: string;
  type: "DOCUMENT" | "DEADLINE" | "FOLLOW_UP" | "RENEWAL";
  channel: "IN_APP" | "SMS";
  completed: boolean;
}

export type CoverageStatus =
  | "NOT_STARTED"
  | "INVENTORY_COMPLETE"
  | "PARTIALLY_VERIFIED"
  | "CORE_VERIFIED"
  | "COMPREHENSIVELY_REVIEWED";

export interface StateUTInfo {
  code: string;
  name: LocalizedString;
  type: "STATE" | "UT";
  wave: 0 | 1 | 2 | 3;
  coverageStatus: CoverageStatus;
  inventoryCount: number;
  verifiedCount: number;
  underReviewCount: number;
  staleCount: number;
  lastFullReviewDate: string | null;
  officialPortalUrl: string;
  helplineNumber: string;
  helplineVerifiedAt: string;
  departmentName: LocalizedString;
  districts: { code: string; name: LocalizedString }[];
  offices: {
    district: string;
    officeName: string;
    address: string;
    phone: string;
    verifiedAt: string;
  }[];
}

export interface AdminErrorReport {
  id: string;
  schemeId?: string;
  schemeSlug?: string;
  schemeName?: string;
  category: "OUTDATED_DEADLINE" | "WRONG_ELIGIBILITY" | "BROKEN_LINK" | "SUSPICIOUS_SITE" | "TRANSLATION_ISSUE";
  description: string;
  suspiciousUrl?: string;
  reportedBy: string;
  reportedAt: string;
  status: "NEW" | "TRIAGING" | "RESOLVED" | "DISMISSED";
  resolutionNotes?: string;
}

export interface AdminSourceRecord extends SourceCitation {
  linkedSchemeSlugs: string[];
  linkHealth: "OK" | "SLOW" | "BROKEN";
  lastCheckedAt: string;
  changeDetected?: {
    detectedAt: string;
    summary: string;
    triageState: "NEW" | "ASSESSED" | "ACTIONED";
  };
}

export interface AdminAuditEntry {
  id: string;
  actor: string;
  role: string;
  action: string;
  entityType: "SCHEME" | "SOURCE" | "REPORT" | "TRANSLATION" | "COVERAGE";
  entityName: string;
  summary: string;
  timestamp: string;
}

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: "NATIONAL_LEAD" | "STATE_STEWARD" | "REVIEWER" | "RULE_ENGINEER" | "LOCALIZATION_EDITOR";
  stateScope: string;
  mfaEnabled: boolean;
  permissions: string[];
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface ApiResponseMeta {
  locale: LocaleCode;
  fetchedAt: string;
  verifiedOnly?: boolean;
  [key: string]: unknown;
}

export interface PaginatedSchemesResponse {
  items: Scheme[];
  totalMatched: number;
  unverifiedHiddenCount: number;
  pagination: PaginationMeta;
  trust: {
    class: TrustClass;
    verificationState: VerificationState;
    verifiedOnly: boolean;
    fetchedAt: string;
  };
  meta: ApiResponseMeta;
}

export interface SchemeDetailResponse {
  scheme: Scheme;
  trust: TrustEnvelope;
  meta: ApiResponseMeta;
}

export interface SchemeSearchSuggestion {
  schemeId: string;
  slug: string;
  officialCode?: string;
  name: LocalizedString;
  localizedName: string;
  shortBenefit: LocalizedString;
  localizedShortBenefit: string;
  level: SchemeLevel | "REGION";
  stateCode?: string;
  sectors: SectorSlug[];
  benefitType: BenefitType;
  maxBenefitInr: number;
  trust: TrustEnvelope;
}

export interface SearchSuggestResponse {
  suggestions: SchemeSearchSuggestion[];
  query: string;
  count: number;
  trust: {
    class: TrustClass;
    verificationState: VerificationState;
    verifiedOnly: boolean;
    fetchedAt: string;
  };
  meta: ApiResponseMeta;
}

export interface StatesListResponse {
  items: StateUTInfo[];
  total: number;
  meta: ApiResponseMeta;
}

export interface StateCoverageSummary {
  code: string;
  name: LocalizedString;
  type: "STATE" | "UT";
  wave: 0 | 1 | 2 | 3;
  coverageStatus: CoverageStatus;
  inventoryCount: number;
  verifiedCount: number;
  underReviewCount: number;
  staleCount: number;
  unverifiedCount: number;
  lastFullReviewDate: string | null;
  officialPortalUrl: string;
}

export interface CoverageOverviewResponse {
  national: {
    centralVerified: number;
    centralStale: number;
    centralUnderReview: number;
    centralUnverified: number;
    centralExpired: number;
    stateVerifiedTotal: number;
    stateInventoryTotal: number;
    stateUnderReviewTotal: number;
    stateStaleTotal: number;
    totalStatesAndUts: number;
    statesCount: number;
    utsCount: number;
  };
  states: StateCoverageSummary[];
  limitations: {
    wave0Note: string;
    wave1Pilot: string;
    disclaimer: string;
  };
  meta: ApiResponseMeta;
}

export interface EligibilityEvaluateResponse {
  results: SchemeEligibilityResult[];
  summary: {
    totalEvaluated: number;
    counts: Record<EligibilityOutcome, number>;
  };
  trust: {
    class: "PRELIMINARY";
    isGovernmentConfirmed: false;
    rulesetVersion: string;
    disclaimer: string;
    fetchedAt: string;
  };
  meta: ApiResponseMeta;
}

export interface ApiHealthResponse {
  status: "ok" | "degraded";
  service: string;
  timestamp: string;
  environment: string;
  database: {
    configured: boolean;
    connected: boolean;
    status: "CONNECTED" | "NOT_CONFIGURED" | "UNAVAILABLE";
    latencyMs?: number;
    message?: string;
  };
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta: {
    timestamp: string;
    locale?: LocaleCode;
  };
}

export type AuthProviderType = "GOOGLE" | "EMAIL_OTP" | "MOBILE_OTP" | "ADMIN_TOTP";

export interface ConnectedIdentitySummary {
  provider: AuthProviderType;
  maskedIdentifier: string;
  verified: boolean;
  linkedAt: string;
}

export interface AuthenticatedUser {
  id: string;
  displayName: string | null;
  email: string | null;
  emailMasked: string | null;
  emailVerified: boolean;
  phoneE164: string | null;
  phoneMasked: string | null;
  phoneVerified: boolean;
  avatarUrl: string | null;
  role:
    | "FARMER"
    | "NATIONAL_LEAD"
    | "STATE_STEWARD"
    | "REVIEWER"
    | "TRANSLATOR"
    | "SUPPORT";
  authMethod?: AuthProviderType;
  totpEnabled?: boolean;
  connectedProviders: AuthProviderType[];
  identities: ConnectedIdentitySummary[];
}

export interface AuthProvidersStatus {
  googleConfigured: boolean;
  emailConfigured: boolean;
  emailDeliveryMode: "LIVE" | "DEV_MOCK" | "UNCONFIGURED";
  smsConfigured: boolean;
  smsProviderName: string;
  smsDeliveryMode: "LIVE" | "DEV_MOCK" | "UNCONFIGURED";
  databaseConfigured?: boolean;
  sessionSecretConfigured?: boolean;
  adminTotpConfigured?: boolean;
}

export interface AuthSessionResponse {
  authenticated: boolean;
  user: AuthenticatedUser | null;
  providers: AuthProvidersStatus;
}

export interface EligibilityHistoryEntry {
  id: string;
  profileSnapshot: FarmerWizardProfile;
  rulesetVersion: string;
  summaryCounts: Record<string, number>;
  matchedSchemeSlugs: string[];
  createdAt: string;
}

export interface RecentlyViewedSchemeEntry {
  schemeId: string;
  schemeSlug: string;
  schemeName: LocalizedString;
  viewedAt: string;
}

export interface UserDataSyncPayload {
  locale: LocaleCode;
  outdoorMode: boolean;
  selectedStateCode: string;
  wizardProfile: FarmerWizardProfile;
  savedSchemeIds: string[];
  documentStatuses: Record<string, Record<string, DocumentCheckStatus>>;
  applications: TrackedApplication[];
  reminders: FarmerReminder[];
  eligibilityHistory: EligibilityHistoryEntry[];
  recentlyViewed: RecentlyViewedSchemeEntry[];
  notificationPrefs: {
    inApp: boolean;
    sms: boolean;
    quietHours: boolean;
    frequency: "IMMEDIATE" | "WEEKLY";
  };
  consents: {
    eligibilityStorage: boolean;
    reminderAlerts: boolean;
    partnerCallback: boolean;
  };
}
