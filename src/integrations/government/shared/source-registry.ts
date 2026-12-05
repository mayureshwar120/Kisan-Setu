import type { ExternalSourceSystem } from "./errors";

export type SourceAccessMode =
  | "AUTHENTICATED_REST_API"
  | "PARTNER_API_WITH_CLIENT_CREDENTIALS"
  | "API_KEY_REST_API"
  | "MANUAL_STEWARD_REGISTRATION";

export type ConnectorReadinessStatus =
  | "READY"
  | "CREDENTIALS_REQUIRED"
  | "PARTNER_APPROVAL_REQUIRED"
  | "MANUAL_IMPORT_READY";

export interface GovernmentSourceDescriptor {
  id: ExternalSourceSystem;
  name: string;
  portalUrl: string;
  docsUrls: string[];
  jurisdictionScope: "CENTRAL_AND_STATE" | "CENTRAL" | "MAHARASHTRA";
  accessMode: SourceAccessMode;
  authRequirement: string;
  requiredEnvVars: string[];
  termsAndRestrictions: string;
}

export interface GovernmentSourceStatus extends GovernmentSourceDescriptor {
  configured: boolean;
  readinessStatus: ConnectorReadinessStatus;
  missingEnvVars: string[];
}

export const GOVERNMENT_SOURCE_REGISTRY: GovernmentSourceDescriptor[] = [
  {
    id: "MYSCHEME",
    name: "myScheme National Platform (MeitY / NeGD)",
    portalUrl: "https://www.myscheme.gov.in/",
    docsUrls: [
      "https://docs.myscheme.in/category/search-versioned-api",
      "https://docs.myscheme.in/category/schemes-versioned-api",
    ],
    jurisdictionScope: "CENTRAL_AND_STATE",
    accessMode: "AUTHENTICATED_REST_API",
    authRequirement:
      "Requires authorized x-api-key header issued via official API Setu / myScheme partner onboarding.",
    requiredEnvVars: ["MYSCHEME_API_BASE_URL", "MYSCHEME_API_KEY"],
    termsAndRestrictions:
      "Authenticated API access only (up to v6.0.0 documented schemas). No unauthenticated scraping permitted.",
  },
  {
    id: "MAHARASHTRA_GR",
    name: "Government of Maharashtra — Government Resolutions (GR) Portal",
    portalUrl: "https://gr.maharashtra.gov.in/1145/Government-Resolutions",
    docsUrls: ["https://gr.maharashtra.gov.in/1145/Government-Resolutions"],
    jurisdictionScope: "MAHARASHTRA",
    accessMode: "MANUAL_STEWARD_REGISTRATION",
    authRequirement:
      "No public developer REST API exists. Requires manual steward registration of official gr.maharashtra.gov.in URLs and Marathi PDFs.",
    requiredEnvVars: [],
    termsAndRestrictions:
      "Unauthorized scraping disabled. Original Marathi GR URL & text preserved as authoritative source; English translations stored separately for review.",
  },
  {
    id: "API_SETU",
    name: "API Setu (MeitY Open API Platform)",
    portalUrl: "https://apisetu.gov.in/",
    docsUrls: ["https://partners.apisetu.gov.in/"],
    jurisdictionScope: "CENTRAL_AND_STATE",
    accessMode: "PARTNER_API_WITH_CLIENT_CREDENTIALS",
    authRequirement:
      "Requires organization verification on API Setu Partners Portal (DigiLocker/MeriPehchaan) to obtain Client ID and API Key.",
    requiredEnvVars: ["APISETU_CLIENT_ID", "APISETU_API_KEY"],
    termsAndRestrictions:
      "Partner approval required per API catalog resource.",
  },
  {
    id: "DATA_GOV_IN",
    name: "Open Government Data (OGD) Platform India",
    portalUrl: "https://data.gov.in/",
    docsUrls: ["https://data.gov.in/"],
    jurisdictionScope: "CENTRAL_AND_STATE",
    accessMode: "API_KEY_REST_API",
    authRequirement:
      "Requires registered data.gov.in account and generated 40-character API key.",
    requiredEnvVars: ["DATA_GOV_IN_API_KEY"],
    termsAndRestrictions:
      "Subject to National Data Sharing and Accessibility Policy (NDSAP) / GODL-India license terms.",
  },
];

/**
 * Computes readiness status for all official sources without ever exposing env values.
 */
export function getGovernmentSourceRegistryStatus(
  env: Record<string, string | undefined> = process.env
): GovernmentSourceStatus[] {
  return GOVERNMENT_SOURCE_REGISTRY.map((source) => {
    const missingEnvVars = source.requiredEnvVars.filter((key) => {
      const val = env[key];
      return !val || !val.trim();
    });
    const configured = missingEnvVars.length === 0;

    let readinessStatus: ConnectorReadinessStatus;
    if (source.accessMode === "MANUAL_STEWARD_REGISTRATION") {
      readinessStatus = "MANUAL_IMPORT_READY";
    } else if (configured) {
      readinessStatus = "READY";
    } else if (source.accessMode === "PARTNER_API_WITH_CLIENT_CREDENTIALS") {
      readinessStatus = "PARTNER_APPROVAL_REQUIRED";
    } else {
      readinessStatus = "CREDENTIALS_REQUIRED";
    }

    return {
      ...source,
      configured,
      readinessStatus,
      missingEnvVars,
    };
  });
}
