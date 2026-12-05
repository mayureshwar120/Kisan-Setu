export interface MySchemeClientConfig {
  baseUrl: string;
  apiKey: string;
  apiVersion: string;
  searchPath: string;
  schemeDetailPath: string;
  schemeDocumentsPath: string;
  schemeFaqsPath: string;
  timeoutMs: number;
  maxRetries: number;
  rateLimitMinIntervalMs: number;
}

export interface MySchemeSearchParams {
  q?: string;
  lang?: "en" | "hi";
  beneficiaryState?: string;
  benefitTypes?: string[];
  limit?: number;
  page?: number;
  sort?: "schemename-asc" | "schemename-desc" | "multiple_sort";
}

export interface MySchemeSearchHit {
  slug: string;
  schemeId: string;
  schemeName: string;
  schemeShortTitle?: string;
  nodalMinistryName?: string;
  nodalDepartmentName?: string;
  stateName?: string;
  level?: "Central" | "State" | "UT" | string;
  briefDescription?: string;
  tags?: string[];
  schemeCategory?: string[];
  benefitTypes?: string[];
}

export interface MySchemeSearchPayload {
  items: MySchemeSearchHit[];
  totalCount: number;
  page: number;
  limit: number;
}

export interface MySchemeDocument {
  documentName: string;
  description?: string;
  mandatory?: boolean;
}

export interface MySchemeFaq {
  question: string;
  answer: string;
}

export interface MySchemeApplicationMode {
  mode: "Online" | "Offline" | "Both" | string;
  steps: string[];
  portalUrl?: string;
}

export interface MySchemeSchemeDetail {
  slug: string;
  schemeId: string;
  schemeName: string;
  schemeNameHi?: string;
  schemeShortTitle?: string;
  nodalMinistryName: string;
  nodalDepartmentName?: string;
  level: "Central" | "State" | string;
  beneficiaryStates?: string[];
  schemeCategory?: string[];
  tags?: string[];
  briefDescription: string;
  detailedDescription?: string;
  benefits: string[];
  benefitType?: string;
  maxBenefitInr?: number;
  eligibilityCriteria: string[];
  exclusions?: string[];
  applicationProcess: MySchemeApplicationMode[];
  officialUrl?: string;
  mySchemePortalUrl?: string;
  publishedDate?: string;
  lastUpdatedDate?: string;
  documents?: MySchemeDocument[];
  faqs?: MySchemeFaq[];
}

export interface MySchemeBundle {
  detail: MySchemeSchemeDetail;
  documents: MySchemeDocument[];
  faqs: MySchemeFaq[];
  apiVersion: string;
  retrievedAt: Date;
}
