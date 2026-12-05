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
import {
  isOfficialMaharashtraGrUrl,
  type MaharashtraGrSubmission,
} from "./types";

export function mapMaharashtraGrToNormalized(
  submission: MaharashtraGrSubmission,
  importedAt: Date = new Date()
): NormalizedExternalScheme {
  const urlCheck = isOfficialMaharashtraGrUrl(submission.officialUrl);
  if (!urlCheck.allowed) {
    throw new UnofficialSourceRejectedError(
      "MAHARASHTRA_GR",
      submission.officialUrl
    );
  }

  if (submission.pdfUrl) {
    const pdfCheck = isOfficialMaharashtraGrUrl(submission.pdfUrl);
    if (!pdfCheck.allowed) {
      throw new UnofficialSourceRejectedError(
        "MAHARASHTRA_GR",
        submission.pdfUrl
      );
    }
  }

  const retrievedAt = submission.retrievedAt ?? importedAt;
  const externalSchemeId = `MH-GR:${submission.grCode}`;

  // Authoritative original Marathi text is ALWAYS preserved.
  // English / Hindi translations remain separate, unapproved reviewable drafts.
  const enTitle =
    submission.englishTranslation?.titleEn ??
    `${submission.titleMr} (Marathi GR — Pending English Review)`;
  const enSummary =
    submission.englishTranslation?.summaryEn ?? submission.summaryMr;
  const hiTitle = submission.hindiTranslation?.titleHi ?? enTitle;
  const hiSummary = submission.hindiTranslation?.summaryHi ?? enSummary;

  const combinedText = [
    submission.titleMr,
    submission.summaryMr,
    submission.englishTranslation?.titleEn ?? "",
    submission.englishTranslation?.summaryEn ?? "",
    submission.departmentNameEn,
  ].join(" ");

  const benefitType = submission.benefitType ?? inferBenefitType(combinedText);
  const sectors =
    submission.sectors && submission.sectors.length > 0
      ? submission.sectors
      : inferSectorsFromText(combinedText, submission.tags ?? []);

  const contentHash =
    submission.documentContentHash ??
    computeContentHash({
      grCode: submission.grCode,
      officialUrl: submission.officialUrl,
      pdfUrl: submission.pdfUrl ?? null,
      publishedDate: submission.publishedDate,
      titleMr: submission.titleMr,
      summaryMr: submission.summaryMr,
      bodyMr: submission.bodyMr ?? null,
    });

  return {
    sourceSystem: "MAHARASHTRA_GR",
    externalSchemeId,
    proposedSlug: normalizeSlug(`mh-gr-${submission.grCode}`),
    officialCode: submission.grCode,
    normalizedName: normalizeSchemeName(
      submission.englishTranslation?.titleEn ?? submission.titleMr
    ),
    name: {
      en: enTitle,
      hi: hiTitle,
      mr: submission.titleMr,
      hiReviewed: false,
      mrReviewed: true,
    },
    departmentName: {
      en: submission.departmentNameEn,
      hi: submission.departmentNameEn,
      mr: submission.departmentNameMr ?? submission.departmentNameEn,
      hiReviewed: false,
      mrReviewed: Boolean(submission.departmentNameMr),
    },
    officialDepartmentDomain: urlCheck.hostname || "gr.maharashtra.gov.in",
    shortBenefit: {
      en: submission.englishTranslation?.shortBenefitEn ?? enSummary.slice(0, 180),
      hi: hiSummary.slice(0, 180),
      mr: submission.summaryMr.slice(0, 180),
      hiReviewed: false,
      mrReviewed: true,
    },
    summary30Sec: {
      en: enSummary,
      hi: hiSummary,
      mr: submission.summaryMr,
      hiReviewed: false,
      mrReviewed: true,
    },
    whoIsItFor: {
      en:
        submission.englishTranslation?.whoIsItForEn ??
        "Maharashtra farmers eligible under this Government Resolution (pending steward review).",
      hi: "इस महाराष्ट्र शासन निर्णय के अंतर्गत पात्र किसान (समीक्षाधीन)।",
      mr: submission.summaryMr,
      hiReviewed: false,
      mrReviewed: true,
    },
    benefitsDescription: {
      en: submission.englishTranslation?.shortBenefitEn ?? enSummary,
      hi: hiSummary,
      mr: submission.summaryMr,
      hiReviewed: false,
      mrReviewed: true,
    },
    benefitsBreakdown: [],
    benefitType,
    maxBenefitInr: submission.maxBenefitInr ?? 0,
    sectors,
    jurisdiction: {
      level: "STATE",
      stateCode: "MH",
      districtCodes: submission.districtCodes,
    },
    eligibilitySummary: {
      en:
        submission.englishTranslation?.eligibilityEn ??
        "Refer to original Marathi Government Resolution for authoritative eligibility rules.",
      hi: "आधिकारिक पात्रता नियमों के लिए मूल मराठी शासन निर्णय देखें।",
      mr: submission.bodyMr ?? submission.summaryMr,
      hiReviewed: false,
      mrReviewed: true,
    },
    eligibilityCriteria: submission.englishTranslation?.eligibilityEn
      ? [
          {
            label: {
              en: submission.englishTranslation.eligibilityEn,
              hi: submission.englishTranslation.eligibilityEn,
              mr: submission.summaryMr,
              hiReviewed: false,
              mrReviewed: true,
            },
            rawText: submission.englishTranslation.eligibilityEn,
            severity: "HARD" as const,
          },
        ]
      : [],
    documents: (submission.englishTranslation?.documentsEn ?? []).map((docName) => ({
      name: {
        en: docName,
        hi: docName,
        mr: docName,
        hiReviewed: false,
        mrReviewed: false,
      },
      slugHint: normalizeSlug(docName),
      requirement: "REQUIRED" as const,
      whyRequired: {
        en: `Specified in Maharashtra GR ${submission.grCode}`,
        hi: `महाराष्ट्र शासन निर्णय ${submission.grCode} में निर्दिष्ट`,
        mr: `महाराष्ट्र शासन निर्णय ${submission.grCode} नुसार आवश्यक`,
        hiReviewed: false,
        mrReviewed: true,
      },
    })),
    applicationSteps: (submission.englishTranslation?.applicationStepsEn ?? []).map(
      (stepText, index) => ({
        position: index + 1,
        track: "ONLINE" as const,
        title: {
          en: `Step ${index + 1}`,
          hi: `चरण ${index + 1}`,
          mr: `टप्पा ${index + 1}`,
          hiReviewed: false,
          mrReviewed: true,
        },
        description: {
          en: stepText,
          hi: stepText,
          mr: stepText,
          hiReviewed: false,
          mrReviewed: false,
        },
        portalUrl: submission.officialUrl,
      })
    ),
    faqs: [],
    tags: Array.from(
      new Set([
        "maharashtra-gr",
        submission.grCode,
        ...(submission.tags ?? []),
      ])
    ),
    provenance: {
      sourceSystem: "MAHARASHTRA_GR",
      externalSchemeId,
      sourceUrl: submission.officialUrl,
      sourceTitle: `${submission.titleMr} (GR ${submission.grCode})`,
      publisher: submission.departmentNameEn,
      sourceKind: "GAZETTE",
      docRef: grCodeOrDocRef(submission),
      sourcePublishedAt:
        submission.publishedDate === "UNKNOWN"
          ? null
          : new Date(`${submission.publishedDate}T00:00:00.000Z`).toISOString(),
      retrievedAt: retrievedAt.toISOString(),
      importedAt: importedAt.toISOString(),
      contentHash,
      allowlisted: true,
      authoritativeLanguage: "mr",
      translationReviewRequired: true,
    },
    structuredExtraction: {
      schemeName: {
        value: submission.titleMr,
        isUnknown: false,
        sourceEvidence: submission.officialUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      shortDescription: {
        value: submission.summaryMr,
        isUnknown: false,
        sourceEvidence: submission.officialUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      detailedDescription: {
        value: submission.bodyMr ?? submission.documentTextExtract ?? "UNKNOWN",
        isUnknown: !(submission.bodyMr || submission.documentTextExtract),
        sourceEvidence: submission.officialUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      benefits: {
        value: submission.englishTranslation?.shortBenefitEn ?? submission.summaryMr,
        isUnknown: false,
        sourceEvidence: submission.officialUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      eligibilityCriteria: {
        value: submission.englishTranslation?.eligibilityEn ?? "UNKNOWN",
        isUnknown: !submission.englishTranslation?.eligibilityEn,
        sourceEvidence: submission.officialUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      exclusionConditions: {
        value: submission.exclusionConditions?.length
          ? submission.exclusionConditions
          : "UNKNOWN",
        isUnknown: !submission.exclusionConditions?.length,
        sourceEvidence: submission.officialUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      requiredDocuments: {
        value: submission.englishTranslation?.documentsEn?.length
          ? submission.englishTranslation.documentsEn
          : "UNKNOWN",
        isUnknown: !submission.englishTranslation?.documentsEn?.length,
        sourceEvidence: submission.officialUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      applicationProcedure: {
        value: submission.englishTranslation?.applicationStepsEn?.length
          ? submission.englishTranslation.applicationStepsEn
          : "UNKNOWN",
        isUnknown: !submission.englishTranslation?.applicationStepsEn?.length,
        sourceEvidence: submission.officialUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      applicationDeadlines: {
        value:
          isUnknownText(submission.applicationDeadlines)
            ? "UNKNOWN"
            : submission.applicationDeadlines!,
        isUnknown: isUnknownText(submission.applicationDeadlines),
        sourceEvidence: submission.officialUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      benefitAmountOrSubsidy: {
        value:
          submission.maxBenefitInr !== undefined && submission.maxBenefitInr > 0
            ? `Up to INR ${submission.maxBenefitInr}`
            : "UNKNOWN",
        isUnknown: !(
          submission.maxBenefitInr !== undefined && submission.maxBenefitInr > 0
        ),
        sourceEvidence: submission.officialUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      department: {
        value: submission.departmentNameEn,
        isUnknown: false,
        sourceEvidence: submission.officialUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      applicableGeography: {
        value: submission.districtCodes?.length
          ? `Maharashtra (${submission.districtCodes.join(", ")})`
          : "Maharashtra",
        isUnknown: false,
        sourceEvidence: submission.officialUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      officialApplicationPortal: {
        value: submission.officialUrl,
        isUnknown: false,
        sourceEvidence: submission.officialUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      helplineDetails: {
        value:
          isUnknownText(submission.helpline)
            ? "UNKNOWN"
            : submission.helpline!,
        isUnknown: isUnknownText(submission.helpline),
        sourceEvidence: submission.officialUrl,
        extractedAt: retrievedAt.toISOString(),
      },
      sourceReferences: {
        value: [submission.officialUrl, ...(submission.pdfUrl ? [submission.pdfUrl] : [])],
        isUnknown: false,
        sourceEvidence: submission.officialUrl,
        extractedAt: retrievedAt.toISOString(),
      },
    },
    rawPayload: {
      grCode: submission.grCode,
      officialUrl: submission.officialUrl,
      pdfUrl: submission.pdfUrl ?? null,
      publishedDate: submission.publishedDate,
      departmentNameEn: submission.departmentNameEn,
      departmentNameMr: submission.departmentNameMr ?? null,
      titleMr: submission.titleMr,
      summaryMr: submission.summaryMr,
      bodyMr: submission.bodyMr ?? null,
      documentFileName: submission.documentFileName ?? null,
      documentTextExtract: submission.documentTextExtract ?? null,
      englishTranslationDraft: submission.englishTranslation ?? null,
      hindiTranslationDraft: submission.hindiTranslation ?? null,
      authoritativeMarathiPreserved: true,
      englishTranslationReviewed: false,
      hindiTranslationReviewed: false,
      archiveUri: submission.archiveUri ?? null,
    },
  };
}

function isUnknownText(value?: string): boolean {
  return !value || !value.trim() || value.trim().toUpperCase() === "UNKNOWN";
}

function grCodeOrDocRef(submission: MaharashtraGrSubmission): string {
  return submission.documentFileName
    ? `${submission.grCode} (${submission.documentFileName})`
    : submission.grCode;
}
