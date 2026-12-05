import { isAllowlistedOfficialUrl } from "@/config/allowlist";
import { UnofficialSourceRejectedError } from "@/integrations/government/shared/errors";
import {
  inferBenefitType,
  inferSectorsFromText,
  normalizeSchemeName,
  normalizeSlug,
} from "@/integrations/government/shared/normalizer";
import {
  computeContentHash,
  type NormalizedExternalScheme,
} from "@/integrations/government/shared/provenance";
import type { MySchemeBundle } from "./types";

const STATE_NAME_TO_CODE: Record<string, string> = {
  maharashtra: "MH",
  "uttar pradesh": "UP",
  "madhya pradesh": "MP",
  gujarat: "GJ",
  karnataka: "KA",
  punjab: "PB",
  haryana: "HR",
  rajasthan: "RJ",
  bihar: "BR",
  "tamil nadu": "TN",
  telangana: "TS",
  "andhra pradesh": "AP",
  odisha: "OD",
  "west bengal": "WB",
  kerala: "KL",
  assam: "AS",
  jharkhand: "JH",
  chhattisgarh: "CG",
  uttarakhand: "UK",
  "himachal pradesh": "HP",
  goa: "GA",
  delhi: "DL",
};

function resolveJurisdiction(
  levelRaw: string,
  beneficiaryStates: string[] = []
): { level: "CENTRAL" | "STATE"; stateCode?: string } {
  const lower = levelRaw.toLowerCase();
  if (lower === "central" || beneficiaryStates.length === 0) {
    return { level: "CENTRAL" };
  }
  const firstState = beneficiaryStates[0]?.trim().toLowerCase() ?? "";
  const stateCode = STATE_NAME_TO_CODE[firstState];
  return {
    level: "STATE",
    stateCode,
  };
}

function parseIsoOrNull(raw?: string): string | null {
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function mapMySchemeBundleToNormalized(
  bundle: MySchemeBundle,
  importedAt: Date = new Date()
): NormalizedExternalScheme {
  const { detail, documents, faqs, apiVersion, retrievedAt } = bundle;

  const fallbackPortalUrl = `https://www.myscheme.gov.in/schemes/${encodeURIComponent(detail.slug)}`;
  const primarySourceUrl =
    detail.officialUrl ?? detail.mySchemePortalUrl ?? fallbackPortalUrl;

  const allowCheck = isAllowlistedOfficialUrl(primarySourceUrl);
  if (!allowCheck.allowed) {
    throw new UnofficialSourceRejectedError("MYSCHEME", primarySourceUrl);
  }

  const jurisdiction = resolveJurisdiction(
    detail.level,
    detail.beneficiaryStates
  );

  const combinedText = [
    detail.schemeName,
    detail.briefDescription,
    detail.detailedDescription ?? "",
    ...detail.benefits,
    ...(detail.schemeCategory ?? []),
  ].join(" ");

  const benefitType = inferBenefitType(
    `${detail.benefitType ?? ""} ${detail.benefits.join(" ")}`
  );
  const sectors = inferSectorsFromText(combinedText, detail.tags ?? []);

  const nameEn = detail.schemeName;
  const nameHi = detail.schemeNameHi ?? nameEn;

  const contentHash = computeContentHash({
    detail,
    documents,
    faqs,
  });

  const summaryEn = detail.detailedDescription || detail.briefDescription;

  return {
    sourceSystem: "MYSCHEME",
    externalSchemeId: detail.schemeId,
    proposedSlug: normalizeSlug(detail.slug),
    officialCode: detail.schemeShortTitle,
    normalizedName: normalizeSchemeName(nameEn),
    name: {
      en: nameEn,
      hi: nameHi,
      mr: nameEn,
      hiReviewed: Boolean(detail.schemeNameHi),
      mrReviewed: false,
    },
    departmentName: {
      en: detail.nodalDepartmentName
        ? `${detail.nodalDepartmentName} (${detail.nodalMinistryName})`
        : detail.nodalMinistryName,
      hi: detail.nodalMinistryName,
      mr: detail.nodalMinistryName,
      hiReviewed: false,
      mrReviewed: false,
    },
    officialDepartmentDomain: allowCheck.hostname || "myscheme.gov.in",
    shortBenefit: {
      en: detail.benefits[0] ?? detail.briefDescription,
      hi: detail.benefits[0] ?? detail.briefDescription,
      mr: detail.benefits[0] ?? detail.briefDescription,
      hiReviewed: false,
      mrReviewed: false,
    },
    summary30Sec: {
      en: summaryEn,
      hi: summaryEn,
      mr: summaryEn,
      hiReviewed: false,
      mrReviewed: false,
    },
    whoIsItFor: {
      en: detail.eligibilityCriteria[0] ?? detail.briefDescription,
      hi: detail.eligibilityCriteria[0] ?? detail.briefDescription,
      mr: detail.eligibilityCriteria[0] ?? detail.briefDescription,
      hiReviewed: false,
      mrReviewed: false,
    },
    benefitsDescription: {
      en: detail.benefits.join(" | "),
      hi: detail.benefits.join(" | "),
      mr: detail.benefits.join(" | "),
      hiReviewed: false,
      mrReviewed: false,
    },
    benefitsBreakdown: detail.benefits.map((b) => ({
      en: b,
      hi: b,
      mr: b,
      hiReviewed: false,
      mrReviewed: false,
    })),
    benefitType,
    maxBenefitInr: detail.maxBenefitInr ?? 0,
    sectors,
    jurisdiction,
    eligibilitySummary: {
      en: detail.eligibilityCriteria.join("; "),
      hi: detail.eligibilityCriteria.join("; "),
      mr: detail.eligibilityCriteria.join("; "),
      hiReviewed: false,
      mrReviewed: false,
    },
    eligibilityCriteria: detail.eligibilityCriteria.map((criterion) => ({
      label: {
        en: criterion,
        hi: criterion,
        mr: criterion,
        hiReviewed: false,
        mrReviewed: false,
      },
      rawText: criterion,
      severity: "HARD" as const,
    })),
    documents: documents.map((doc) => ({
      name: {
        en: doc.documentName,
        hi: doc.documentName,
        mr: doc.documentName,
        hiReviewed: false,
        mrReviewed: false,
      },
      slugHint: normalizeSlug(doc.documentName),
      requirement: doc.mandatory === false ? "CONDITIONAL" : "REQUIRED",
      whyRequired: {
        en: doc.description ?? `Required as per ${detail.schemeName} guidelines.`,
        hi: doc.description ?? `Required as per ${detail.schemeName} guidelines.`,
        mr: doc.description ?? `Required as per ${detail.schemeName} guidelines.`,
        hiReviewed: false,
        mrReviewed: false,
      },
    })),
    applicationSteps: detail.applicationProcess.flatMap((mode) =>
      mode.steps.map((stepText, idx) => ({
        position: idx + 1,
        track: mode.mode.toLowerCase() === "offline" ? "OFFLINE" : "ONLINE",
        title: {
          en: `${mode.mode} Step ${idx + 1}`,
          hi: `${mode.mode} Step ${idx + 1}`,
          mr: `${mode.mode} Step ${idx + 1}`,
          hiReviewed: false,
          mrReviewed: false,
        },
        description: {
          en: stepText,
          hi: stepText,
          mr: stepText,
          hiReviewed: false,
          mrReviewed: false,
        },
        portalUrl: mode.portalUrl ?? primarySourceUrl,
      }))
    ),
    faqs: faqs.map((faq) => ({
      question: {
        en: faq.question,
        hi: faq.question,
        mr: faq.question,
        hiReviewed: false,
        mrReviewed: false,
      },
      answer: {
        en: faq.answer,
        hi: faq.answer,
        mr: faq.answer,
        hiReviewed: false,
        mrReviewed: false,
      },
    })),
    tags: Array.from(
      new Set([
        ...(detail.tags ?? []),
        ...(detail.schemeCategory ?? []),
        detail.slug,
      ])
    ),
    provenance: {
      sourceSystem: "MYSCHEME",
      externalSchemeId: detail.schemeId,
      externalSlug: detail.slug,
      sourceUrl: primarySourceUrl,
      sourceTitle: `${detail.schemeName} — myScheme Official Entry`,
      publisher: detail.nodalMinistryName,
      sourceKind: "PORTAL",
      docRef: detail.schemeShortTitle ?? detail.schemeId,
      apiVersion,
      sourcePublishedAt: parseIsoOrNull(
        detail.publishedDate ?? detail.lastUpdatedDate
      ),
      retrievedAt: retrievedAt.toISOString(),
      importedAt: importedAt.toISOString(),
      contentHash,
      allowlisted: allowCheck.allowed,
      authoritativeLanguage: "en",
      translationReviewRequired: true,
    },
    structuredExtraction: {
      schemeName: {
        value: detail.schemeName,
        isUnknown: false,
        sourceEvidence: primarySourceUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      shortDescription: {
        value: detail.briefDescription,
        isUnknown: false,
        sourceEvidence: primarySourceUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      detailedDescription: {
        value: detail.detailedDescription || "UNKNOWN",
        isUnknown: !detail.detailedDescription,
        sourceEvidence: primarySourceUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      benefits: {
        value: detail.benefits,
        isUnknown: detail.benefits.length === 0,
        sourceEvidence: primarySourceUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      eligibilityCriteria: {
        value: detail.eligibilityCriteria,
        isUnknown: detail.eligibilityCriteria.length === 0,
        sourceEvidence: primarySourceUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      exclusionConditions: {
        value: detail.exclusions?.length ? detail.exclusions : "UNKNOWN",
        isUnknown: !detail.exclusions?.length,
        sourceEvidence: primarySourceUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      requiredDocuments: {
        value: documents.length
          ? documents.map((d) => d.documentName)
          : "UNKNOWN",
        isUnknown: documents.length === 0,
        sourceEvidence: primarySourceUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      applicationProcedure: {
        value: detail.applicationProcess.length
          ? detail.applicationProcess.flatMap((m) => m.steps)
          : "UNKNOWN",
        isUnknown: detail.applicationProcess.length === 0,
        sourceEvidence: primarySourceUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      applicationDeadlines: {
        value: "UNKNOWN",
        isUnknown: true,
        sourceEvidence: primarySourceUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      benefitAmountOrSubsidy: {
        value:
          detail.maxBenefitInr !== undefined && detail.maxBenefitInr > 0
            ? `Up to INR ${detail.maxBenefitInr}`
            : detail.benefits[0] || "UNKNOWN",
        isUnknown:
          !(detail.maxBenefitInr !== undefined && detail.maxBenefitInr > 0) &&
          detail.benefits.length === 0,
        sourceEvidence: primarySourceUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      department: {
        value: detail.nodalDepartmentName
          ? `${detail.nodalDepartmentName} (${detail.nodalMinistryName})`
          : detail.nodalMinistryName,
        isUnknown: false,
        sourceEvidence: primarySourceUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      applicableGeography: {
        value:
          jurisdiction.level === "CENTRAL"
            ? "All India (Central)"
            : detail.beneficiaryStates?.join(", ") || "UNKNOWN",
        isUnknown:
          jurisdiction.level !== "CENTRAL" && !detail.beneficiaryStates?.length,
        sourceEvidence: primarySourceUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      officialApplicationPortal: {
        value: primarySourceUrl,
        isUnknown: false,
        sourceEvidence: primarySourceUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      helplineDetails: {
        value: "UNKNOWN",
        isUnknown: true,
        sourceEvidence: primarySourceUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      sourceReferences: {
        value: [primarySourceUrl],
        isUnknown: false,
        sourceEvidence: primarySourceUrl,
        extractedAt: retrievedAt.toISOString(),
      },
    },
    rawPayload: {
      detail,
      documents,
      faqs,
    },
  };
}
