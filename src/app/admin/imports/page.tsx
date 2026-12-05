"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  DownloadCloud,
  FileWarning,
  History,
  Play,
  ShieldAlert,
} from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { adminClient } from "@/lib/api/adminClient";
import type { AdminSchemeSummaryItem } from "@/services/admin/adminService";
import { GOVERNMENT_SOURCE_REGISTRY } from "@/integrations/government/shared/source-registry";
import { getAdminVerificationBadge } from "@/integrations/government/shared/labels";
import {
  computeMissingExtractionFields,
  type StructuredFieldExtraction,
} from "@/integrations/government/shared/extraction";
import type { SourceInventoryEntry } from "@/integrations/government/shared/source-inventory";
import { SourceInventoryExplorer } from "@/components/admin/SourceInventoryExplorer";
import { verifyNormalizedScheme } from "@/integrations/government/verification/verifier";
import { getClassificationBadge } from "@/integrations/government/verification/labels";
import {
  detectSchemeDuplicates,
  type DuplicateDetectionReport,
  type ExistingSchemeIndexEntry,
} from "@/integrations/government/shared/deduplication";
import {
  inferBenefitType,
  inferSectorsFromText,
  normalizeSchemeName,
  normalizeSlug,
} from "@/integrations/government/shared/normalizer";
import type { NormalizedExternalScheme } from "@/integrations/government/shared/provenance";
import type { ExternalSourceSystem } from "@/integrations/government/shared/errors";
import { mySchemeDetailSchema } from "@/integrations/government/myscheme/schemas";
import {
  isOfficialMaharashtraGrUrl,
  maharashtraGrSubmissionSchema,
} from "@/integrations/government/maharashtra/types";
import type { SchemeLevel, VerificationState } from "@/types/domain";
import { Button, Card, Input, SelectNative } from "@/components/ui/primitives";

const SAMPLE_MYSCHEME_FIXTURE = {
  slug: "dev-fixture-agri-infrastructure-sample",
  schemeId: "DEV-FIXTURE-MYSCHEME-001",
  schemeName: "Development Fixture — Sample Central Agri Support",
  nodalMinistryName: "Ministry of Agriculture & Farmers Welfare (Dev Fixture)",
  level: "Central",
  briefDescription:
    "Development fixture payload for testing myScheme schema validation, mapping, and duplicate detection.",
  benefits: ["Up to 3% interest subvention (Dev Fixture Only)"],
  eligibilityCriteria: [
    "Sample farmer eligibility criterion for pipeline testing only",
  ],
  applicationProcess: [
    {
      mode: "Online",
      steps: ["Submit sample details via official portal (Dev Fixture)."],
      portalUrl: "https://www.myscheme.gov.in/",
    },
  ],
  officialUrl: "https://www.myscheme.gov.in/",
  publishedDate: "2026-11-15",
};

interface ImportHistoryEntry {
  id: string;
  sourceSystem: ExternalSourceSystem;
  mode: "DRY_RUN" | "STAGED_UNVERIFIED";
  externalSchemeId: string;
  schemeName: string;
  decision: string;
  status: "SUCCESS" | "ERROR";
  errorMessage?: string;
  timestamp: string;
}

export default function AdminImportsPage() {
  const pushToast = useAppStore((s) => s.pushToast);

  const [dbSchemes, setDbSchemes] = useState<AdminSchemeSummaryItem[]>([]);
  const [dbLoadError, setDbLoadError] = useState<string | null>(null);
  const [staging, setStaging] = useState(false);

  const loadDbSchemes = useCallback(async () => {
    setDbLoadError(null);
    try {
      const res = await adminClient.listSchemes();
      setDbSchemes(res.items);
    } catch (err) {
      setDbSchemes([]);
      setDbLoadError(
        err instanceof Error
          ? err.message
          : "Database queue unavailable; Dry-Run preview remains usable."
      );
    }
  }, []);

  useEffect(() => {
    void loadDbSchemes();
  }, [loadDbSchemes]);

  const [sourceTab, setSourceTab] = useState<"MYSCHEME" | "MAHARASHTRA_GR">(
    "MYSCHEME"
  );
  const [mySchemeJson, setMySchemeJson] = useState<string>(
    JSON.stringify(SAMPLE_MYSCHEME_FIXTURE, null, 2)
  );

  // Maharashtra GR form state
  const [grCode, setGrCode] = useState("DEV-GR-2026-1145");
  const [grUrl, setGrUrl] = useState(
    "https://gr.maharashtra.gov.in/1145/Government-Resolutions"
  );
  const [grDeptEn, setGrDeptEn] = useState(
    "Department of Agriculture, Government of Maharashtra"
  );
  const [grTitleMr, setGrTitleMr] = useState(
    "विकास चाचणी — महाराष्ट्र कृषी शासन निर्णय नमुना"
  );
  const [grSummaryMr, setGrSummaryMr] = useState(
    "हा केवळ चाचणीसाठी असलेला शासन निर्णय नमुना आहे. मूळ मराठी मजकूर जतन केला जातो."
  );
  const [grPublishedDate, setGrPublishedDate] = useState("2026-11-20");
  const [grTitleEnDraft, setGrTitleEnDraft] = useState(
    "Dev Sample — Maharashtra Agriculture GR Draft Translation"
  );
  const [grSummaryEnDraft, setGrSummaryEnDraft] = useState(
    "Development sample English draft translation stored separately from authoritative Marathi GR text."
  );
  const [grFileName, setGrFileName] = useState("");
  const [grFileHash, setGrFileHash] = useState("");
  const [grTextExtract, setGrTextExtract] = useState("");
  const [grDeadlines, setGrDeadlines] = useState("UNKNOWN");
  const [grExclusions, setGrExclusions] = useState("UNKNOWN");
  const [grHelpline, setGrHelpline] = useState("UNKNOWN");

  const [previewResult, setPreviewResult] = useState<{
    normalized: NormalizedExternalScheme;
    dedup: DuplicateDetectionReport;
    isDevFixture: boolean;
  } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [history, setHistory] = useState<ImportHistoryEntry[]>([]);

  const existingIndex: ExistingSchemeIndexEntry[] = useMemo(
    () =>
      dbSchemes.map((s) => ({
        schemeId: s.id,
        slug: s.slug,
        schemeNameEn: s.nameEn,
        schemeNameMr: s.nameMr,
        normalizedName: normalizeSchemeName(s.nameEn),
        level: s.level as SchemeLevel,
        stateCode: s.stateCode ?? null,
        sourceSystem: null,
        externalSchemeId: s.officialCode ?? null,
        sourceUrl: s.officialPortalUrl,
        latestVersionId: s.latestVersionId ?? s.id,
        latestVersionNo: s.latestVersionNo ?? "v1.0",
        latestVerificationState: s.verificationState as VerificationState,
        isImmutable: s.verificationState === "VERIFIED",
        latestContentHash: null,
      })),
    [dbSchemes]
  );

  const handleGrFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setGrFileName(file.name);
    const buffer = await file.arrayBuffer();
    if (typeof window !== "undefined" && window.crypto?.subtle) {
      const digest = await window.crypto.subtle.digest("SHA-256", buffer);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      setGrFileHash(hex);
    }
    if (
      file.type.startsWith("text/") ||
      file.name.toLowerCase().endsWith(".txt") ||
      file.name.toLowerCase().endsWith(".md")
    ) {
      const text = new TextDecoder("utf-8").decode(buffer);
      setGrTextExtract(text.slice(0, 4000));
    }
    pushToast({
      title: "Official GR Document Attached",
      description: `${file.name} attached for steward review & SHA-256 provenance.`,
      variant: "default",
    });
  };

  const handleLoadInventoryEntry = (entry: SourceInventoryEntry) => {
    setPreviewError(null);
    setPreviewResult(null);

    const ext = entry.extraction;
    const toList = (val: string | string[]) =>
      Array.isArray(val) ? val : [val];

    if (entry.sourceSystemRecommendation === "MYSCHEME") {
      setSourceTab("MYSCHEME");
      const draftPayload = {
        slug: normalizeSlug(entry.id),
        schemeId: entry.externalSchemeIdHint,
        schemeName: entry.schemeName.en,
        schemeNameHi: entry.schemeName.hi,
        nodalMinistryName: entry.responsibleMinistryOrDepartment,
        level: entry.jurisdiction === "CENTRAL" ? "Central" : "State",
        schemeCategory: [entry.category],
        briefDescription: String(ext.shortDescription.value),
        detailedDescription: ext.detailedDescription.isUnknown
          ? undefined
          : String(ext.detailedDescription.value),
        benefits: toList(ext.benefits.value),
        eligibilityCriteria: toList(ext.eligibilityCriteria.value),
        exclusions: ext.exclusionConditions.isUnknown
          ? undefined
          : toList(ext.exclusionConditions.value),
        officialUrl: entry.officialSchemeUrl,
        publishedDate:
          entry.publicationDate === "UNKNOWN"
            ? undefined
            : entry.publicationDate,
      };
      setMySchemeJson(JSON.stringify(draftPayload, null, 2));
    } else {
      setSourceTab("MAHARASHTRA_GR");
      setGrCode(entry.externalSchemeIdHint);
      setGrUrl(
        entry.officialGuidelineUrl !== "UNKNOWN"
          ? entry.officialGuidelineUrl
          : entry.officialSchemeUrl
      );
      setGrDeptEn(entry.responsibleMinistryOrDepartment);
      setGrPublishedDate(entry.publicationDate);
      setGrTitleMr(entry.schemeName.mr ?? entry.schemeName.en);
      setGrTitleEnDraft(entry.schemeName.en);
      const summaryText = String(ext.shortDescription.value);
      setGrSummaryMr(summaryText);
      setGrSummaryEnDraft(summaryText);
      setGrDeadlines(
        ext.applicationDeadlines.isUnknown
          ? "UNKNOWN"
          : String(ext.applicationDeadlines.value)
      );
      setGrExclusions(
        ext.exclusionConditions.isUnknown
          ? "UNKNOWN"
          : toList(ext.exclusionConditions.value).join("; ")
      );
      setGrHelpline(
        ext.helplineDetails.isUnknown
          ? "UNKNOWN"
          : String(ext.helplineDetails.value)
      );
    }

    pushToast({
      title: "Loaded into Preview Editor",
      description: `${entry.schemeName.en} loaded with explicit UNKNOWN markers for unverified fields.`,
      variant: "default",
    });
  };

  const makeField = (
    value: string | string[],
    evidence: string,
    extractedAt: string
  ) => {
    const isUnknown = Array.isArray(value)
      ? value.length === 0 || value.every((v) => v.trim().toUpperCase() === "UNKNOWN")
      : !value.trim() || value.trim().toUpperCase() === "UNKNOWN";
    return {
      value: isUnknown ? "UNKNOWN" : value,
      isUnknown,
      sourceEvidence: evidence,
      extractedAt,
    };
  };

  const runPreview = () => {
    setPreviewError(null);
    setPreviewResult(null);

    if (sourceTab === "MYSCHEME") {
      let raw: unknown;
      try {
        raw = JSON.parse(mySchemeJson);
      } catch {
        const msg = "Invalid JSON syntax in myScheme payload.";
        setPreviewError(msg);
        setHistory((h) => [
          {
            id: `hist-${Date.now()}`,
            sourceSystem: "MYSCHEME",
            mode: "DRY_RUN",
            externalSchemeId: "N/A",
            schemeName: "Parse Error",
            decision: "FAILED",
            status: "ERROR",
            errorMessage: msg,
            timestamp: new Date().toISOString(),
          },
          ...h,
        ]);
        return;
      }

      const parsed = mySchemeDetailSchema.safeParse(raw);
      if (!parsed.success) {
        const msg = parsed.error.issues
          .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
          .join("; ");
        setPreviewError(msg);
        setHistory((h) => [
          {
            id: `hist-${Date.now()}`,
            sourceSystem: "MYSCHEME",
            mode: "DRY_RUN",
            externalSchemeId: "INVALID",
            schemeName: "Schema Validation Failed",
            decision: "FAILED",
            status: "ERROR",
            errorMessage: msg,
            timestamp: new Date().toISOString(),
          },
          ...h,
        ]);
        return;
      }

      const d = parsed.data;
      const nowIso = new Date().toISOString();
      const sourceUrl =
        d.officialUrl ??
        d.mySchemePortalUrl ??
        `https://www.myscheme.gov.in/schemes/${d.slug}`;

      const normalized: NormalizedExternalScheme = {
        sourceSystem: "MYSCHEME",
        externalSchemeId: d.schemeId,
        proposedSlug: normalizeSlug(d.slug),
        officialCode: d.schemeShortTitle,
        normalizedName: normalizeSchemeName(d.schemeName),
        name: { en: d.schemeName, hi: d.schemeName, mr: d.schemeName },
        departmentName: {
          en: d.nodalMinistryName,
          hi: d.nodalMinistryName,
          mr: d.nodalMinistryName,
        },
        officialDepartmentDomain: "myscheme.gov.in",
        shortBenefit: {
          en: d.benefits[0] ?? d.briefDescription,
          hi: d.benefits[0] ?? d.briefDescription,
          mr: d.benefits[0] ?? d.briefDescription,
        },
        summary30Sec: {
          en: d.detailedDescription ?? d.briefDescription,
          hi: d.detailedDescription ?? d.briefDescription,
          mr: d.detailedDescription ?? d.briefDescription,
        },
        whoIsItFor: {
          en: d.eligibilityCriteria[0] ?? d.briefDescription,
          hi: d.eligibilityCriteria[0] ?? d.briefDescription,
          mr: d.eligibilityCriteria[0] ?? d.briefDescription,
        },
        benefitsDescription: {
          en: d.benefits.join(" | "),
          hi: d.benefits.join(" | "),
          mr: d.benefits.join(" | "),
        },
        benefitsBreakdown: [],
        benefitType: inferBenefitType(d.benefits.join(" ")),
        maxBenefitInr: d.maxBenefitInr ?? 0,
        sectors: inferSectorsFromText(
          `${d.schemeName} ${d.briefDescription}`,
          d.tags ?? []
        ),
        jurisdiction: {
          level: d.level.toLowerCase() === "state" ? "STATE" : "CENTRAL",
        },
        eligibilitySummary: {
          en: d.eligibilityCriteria.join("; "),
          hi: d.eligibilityCriteria.join("; "),
          mr: d.eligibilityCriteria.join("; "),
        },
        eligibilityCriteria: [],
        documents: (d.documents ?? []).map((doc) => ({
          name: {
            en: doc.documentName,
            hi: doc.documentName,
            mr: doc.documentName,
          },
          slugHint: normalizeSlug(doc.documentName),
          requirement: doc.mandatory === false ? "CONDITIONAL" : "REQUIRED",
          whyRequired: {
            en: doc.description ?? "Per scheme guidelines",
            hi: doc.description ?? "Per scheme guidelines",
            mr: doc.description ?? "Per scheme guidelines",
          },
        })),
        applicationSteps: [],
        faqs: [],
        tags: d.tags ?? [],
        provenance: {
          sourceSystem: "MYSCHEME",
          externalSchemeId: d.schemeId,
          externalSlug: d.slug,
          sourceUrl,
          sourceTitle: `${d.schemeName} — myScheme`,
          publisher: d.nodalMinistryName,
          sourceKind: "PORTAL",
          sourcePublishedAt: d.publishedDate ?? null,
          retrievedAt: nowIso,
          importedAt: nowIso,
          contentHash: `preview-${d.schemeId}-${d.schemeName.length}`,
          allowlisted: true,
          authoritativeLanguage: "en",
          translationReviewRequired: true,
        },
        structuredExtraction: {
          schemeName: makeField(d.schemeName, sourceUrl, nowIso),
          shortDescription: makeField(d.briefDescription, sourceUrl, nowIso),
          detailedDescription: makeField(
            d.detailedDescription ?? "UNKNOWN",
            sourceUrl,
            nowIso
          ),
          benefits: makeField(d.benefits, sourceUrl, nowIso),
          eligibilityCriteria: makeField(
            d.eligibilityCriteria,
            sourceUrl,
            nowIso
          ),
          exclusionConditions: makeField(
            d.exclusions ?? "UNKNOWN",
            sourceUrl,
            nowIso
          ),
          requiredDocuments: makeField(
            (d.documents ?? []).map((doc) => doc.documentName),
            sourceUrl,
            nowIso
          ),
          applicationProcedure: makeField(
            d.applicationProcess.flatMap((p) => p.steps),
            sourceUrl,
            nowIso
          ),
          applicationDeadlines: makeField("UNKNOWN", sourceUrl, nowIso),
          benefitAmountOrSubsidy: makeField(
            d.maxBenefitInr ? `INR ${d.maxBenefitInr}` : "UNKNOWN",
            sourceUrl,
            nowIso
          ),
          department: makeField(d.nodalMinistryName, sourceUrl, nowIso),
          applicableGeography: makeField(
            d.beneficiaryStates?.join(", ") || d.level,
            sourceUrl,
            nowIso
          ),
          officialApplicationPortal: makeField(
            d.officialUrl ?? sourceUrl,
            sourceUrl,
            nowIso
          ),
          helplineDetails: makeField("UNKNOWN", sourceUrl, nowIso),
          sourceReferences: makeField([sourceUrl], sourceUrl, nowIso),
        } satisfies StructuredFieldExtraction,
        rawPayload: d as unknown as Record<string, unknown>,
      };

      const dedup = detectSchemeDuplicates(normalized, existingIndex);
      setPreviewResult({ normalized, dedup, isDevFixture: true });
      setHistory((h) => [
        {
          id: `hist-${Date.now()}`,
          sourceSystem: "MYSCHEME",
          mode: "DRY_RUN",
          externalSchemeId: normalized.externalSchemeId,
          schemeName: normalized.name.en,
          decision: dedup.decision,
          status: "SUCCESS",
          timestamp: nowIso,
        },
        ...h,
      ]);
      return;
    }

    // Maharashtra GR preview
    const urlCheck = isOfficialMaharashtraGrUrl(grUrl);
    if (!urlCheck.allowed) {
      const msg =
        "Official Maharashtra GR URL must use HTTPS on gr.maharashtra.gov.in or maharashtra.gov.in.";
      setPreviewError(msg);
      return;
    }

    const parsedGr = maharashtraGrSubmissionSchema.safeParse({
      grCode,
      officialUrl: grUrl,
      departmentNameEn: grDeptEn,
      titleMr: grTitleMr,
      summaryMr: grSummaryMr,
      publishedDate: grPublishedDate || "UNKNOWN",
      documentContentHash: grFileHash || undefined,
      documentFileName: grFileName || undefined,
      documentTextExtract: grTextExtract || undefined,
      applicationDeadlines: grDeadlines || "UNKNOWN",
      exclusionConditions:
        grExclusions && grExclusions.trim().toUpperCase() !== "UNKNOWN"
          ? grExclusions.split(";").map((s) => s.trim()).filter(Boolean)
          : undefined,
      helpline: grHelpline || "UNKNOWN",
      englishTranslation: {
        titleEn: grTitleEnDraft || undefined,
        summaryEn: grSummaryEnDraft || undefined,
      },
    });

    if (!parsedGr.success) {
      setPreviewError(
        parsedGr.error.issues
          .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
          .join("; ")
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const gr = parsedGr.data;
    const enTitle =
      gr.englishTranslation?.titleEn ??
      `${gr.titleMr} (Marathi GR — Pending English Review)`;
    const normalized: NormalizedExternalScheme = {
      sourceSystem: "MAHARASHTRA_GR",
      externalSchemeId: `MH-GR:${gr.grCode}`,
      proposedSlug: normalizeSlug(`mh-gr-${gr.grCode}`),
      officialCode: gr.grCode,
      normalizedName: normalizeSchemeName(enTitle),
      name: {
        en: enTitle,
        hi: enTitle,
        mr: gr.titleMr,
        hiReviewed: false,
        mrReviewed: true,
      },
      departmentName: {
        en: gr.departmentNameEn,
        hi: gr.departmentNameEn,
        mr: gr.departmentNameEn,
      },
      officialDepartmentDomain: urlCheck.hostname,
      shortBenefit: {
        en: gr.englishTranslation?.summaryEn ?? gr.summaryMr,
        hi: gr.summaryMr,
        mr: gr.summaryMr,
      },
      summary30Sec: {
        en: gr.englishTranslation?.summaryEn ?? gr.summaryMr,
        hi: gr.summaryMr,
        mr: gr.summaryMr,
      },
      whoIsItFor: {
        en: "Maharashtra farmers under GR scope (pending review)",
        hi: "महाराष्ट्र के किसान (समीक्षाधीन)",
        mr: gr.summaryMr,
      },
      benefitsDescription: {
        en: gr.englishTranslation?.summaryEn ?? gr.summaryMr,
        hi: gr.summaryMr,
        mr: gr.summaryMr,
      },
      benefitsBreakdown: [],
      benefitType: inferBenefitType(`${gr.titleMr} ${gr.summaryMr}`),
      maxBenefitInr: 0,
      sectors: inferSectorsFromText(`${gr.titleMr} ${gr.summaryMr}`),
      jurisdiction: { level: "STATE", stateCode: "MH" },
      eligibilitySummary: {
        en: "Refer to authoritative Marathi GR",
        hi: "मूल मराठी शासन निर्णय देखें",
        mr: gr.summaryMr,
      },
      eligibilityCriteria: [],
      documents: [],
      applicationSteps: [],
      faqs: [],
      tags: ["maharashtra-gr", gr.grCode],
      provenance: {
        sourceSystem: "MAHARASHTRA_GR",
        externalSchemeId: `MH-GR:${gr.grCode}`,
        sourceUrl: gr.officialUrl,
        sourceTitle: `${gr.titleMr} (GR ${gr.grCode})`,
        publisher: gr.departmentNameEn,
        sourceKind: "GAZETTE",
        docRef: gr.documentFileName
          ? `${gr.grCode} (${gr.documentFileName})`
          : gr.grCode,
        sourcePublishedAt:
          gr.publishedDate === "UNKNOWN"
            ? null
            : `${gr.publishedDate}T00:00:00.000Z`,
        retrievedAt: nowIso,
        importedAt: nowIso,
        contentHash: gr.documentContentHash ?? `preview-gr-${gr.grCode}`,
        allowlisted: true,
        authoritativeLanguage: "mr",
        translationReviewRequired: true,
      },
      structuredExtraction: {
        schemeName: makeField(gr.titleMr, gr.officialUrl, nowIso),
        shortDescription: makeField(gr.summaryMr, gr.officialUrl, nowIso),
        detailedDescription: makeField(
          gr.documentTextExtract ?? "UNKNOWN",
          gr.officialUrl,
          nowIso
        ),
        benefits: makeField("UNKNOWN", gr.officialUrl, nowIso),
        eligibilityCriteria: makeField("UNKNOWN", gr.officialUrl, nowIso),
        exclusionConditions: makeField(
          gr.exclusionConditions ?? "UNKNOWN",
          gr.officialUrl,
          nowIso
        ),
        requiredDocuments: makeField("UNKNOWN", gr.officialUrl, nowIso),
        applicationProcedure: makeField("UNKNOWN", gr.officialUrl, nowIso),
        applicationDeadlines: makeField(
          gr.applicationDeadlines ?? "UNKNOWN",
          gr.officialUrl,
          nowIso
        ),
        benefitAmountOrSubsidy: makeField("UNKNOWN", gr.officialUrl, nowIso),
        department: makeField(gr.departmentNameEn, gr.officialUrl, nowIso),
        applicableGeography: makeField("Maharashtra", gr.officialUrl, nowIso),
        officialApplicationPortal: makeField(
          gr.officialUrl,
          gr.officialUrl,
          nowIso
        ),
        helplineDetails: makeField(
          gr.helpline ?? "UNKNOWN",
          gr.officialUrl,
          nowIso
        ),
        sourceReferences: makeField([gr.officialUrl], gr.officialUrl, nowIso),
      } satisfies StructuredFieldExtraction,
      rawPayload: gr as unknown as Record<string, unknown>,
    };

    const dedup = detectSchemeDuplicates(normalized, existingIndex);
    setPreviewResult({ normalized, dedup, isDevFixture: true });
    setHistory((h) => [
      {
        id: `hist-${Date.now()}`,
        sourceSystem: "MAHARASHTRA_GR",
        mode: "DRY_RUN",
        externalSchemeId: normalized.externalSchemeId,
        schemeName: normalized.name.mr,
        decision: dedup.decision,
        status: "SUCCESS",
        timestamp: nowIso,
      },
      ...h,
    ]);
  };

  const stageAsUnverified = async () => {
    if (!previewResult || staging) return;
    const { normalized, dedup } = previewResult;
    if (dedup.decision === "UNCHANGED_SKIP") {
      pushToast({
        title: "Skipped Idempotently",
        description: "Matching record with identical content already exists.",
        variant: "warning",
      });
      return;
    }

    setStaging(true);
    try {
      const payload =
        normalized.sourceSystem === "MYSCHEME"
          ? {
              sourceSystem: "MYSCHEME",
              payloads: [{ detail: normalized.rawPayload }],
              initialState: "UNVERIFIED",
            }
          : {
              sourceSystem: "MAHARASHTRA_GR",
              submissions: [normalized.rawPayload],
              initialState: "UNVERIFIED",
            };

      const res = await adminClient.executeImport(payload);
      const item = res.items[0];
      setHistory((h) => [
        {
          id: `hist-${Date.now()}`,
          sourceSystem: normalized.sourceSystem,
          mode: "STAGED_UNVERIFIED",
          externalSchemeId: normalized.externalSchemeId,
          schemeName: normalized.name.en,
          decision: item?.action ?? "CREATED_UNVERIFIED",
          status: "SUCCESS",
          timestamp: new Date().toISOString(),
        },
        ...h,
      ]);
      await loadDbSchemes();
      pushToast({
        title: "Staged in Database as Imported — Not Verified",
        description:
          "Record stored strictly unverified. Independent two-person review is required before publication.",
        variant: "success",
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to stage import in backend.";
      setHistory((h) => [
        {
          id: `hist-${Date.now()}`,
          sourceSystem: normalized.sourceSystem,
          mode: "STAGED_UNVERIFIED",
          externalSchemeId: normalized.externalSchemeId,
          schemeName: normalized.name.en,
          decision: "FAILED",
          status: "ERROR",
          errorMessage: msg,
          timestamp: new Date().toISOString(),
        },
        ...h,
      ]);
      pushToast({
        title: "Could not stage import to PostgreSQL",
        description: msg,
        variant: "error",
      });
    } finally {
      setStaging(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">
            Government Data Imports, Preview & Sync Queue
          </h1>
          <p className="text-sm text-ink-muted">
            Preview official source payloads, inspect duplicate detection, and stage records strictly as Imported — Not Verified.
          </p>
        </div>
        <Link
          href="/admin/review"
          className="min-h-[44px] px-4 py-2 rounded-input bg-brand-teal text-white text-sm font-semibold inline-flex items-center gap-1.5"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>Open Review Queue</span>
        </Link>
      </div>

      {/* Explicit Offline / Dev Fixture Notice */}
      <Card className="p-4 border-brand-turmeric bg-brand-turmeric-soft/40 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#8C5A00] shrink-0 mt-0.5" />
        <div className="text-sm space-y-1">
          <p className="font-bold text-ink">
            Development Fixture & Offline Preview Mode (PostgreSQL & Live API Keys Not Connected)
          </p>
          <p className="text-ink-muted">
            No live myScheme credentials or PostgreSQL connection are active. Staged records below are clearly marked as development fixtures (<code>isDemoFixture: true</code>) and <strong>Imported — Not Verified</strong>. Real government records are never fabricated.
          </p>
        </div>
      </Card>

      {/* Connector Sync Readiness Summary */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {GOVERNMENT_SOURCE_REGISTRY.map((src) => (
          <Card key={src.id} className="p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-ink">{src.id}</span>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-surface-sand border border-surface-border">
                {src.accessMode === "MANUAL_STEWARD_REGISTRATION"
                  ? "Manual Ready"
                  : "Awaiting Key"}
              </span>
            </div>
            <p className="text-xs text-ink-muted line-clamp-2">{src.name}</p>
          </Card>
        ))}
      </div>

      {/* Stage 6: 5-Stage Lifecycle & Central/Maharashtra Source Inventory */}
      <SourceInventoryExplorer onLoadIntoPreview={handleLoadInventoryEntry} />

      {/* Import Preview Panel */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <DownloadCloud className="w-5 h-5 text-brand-teal" />
            <h2 className="font-bold text-lg text-ink">Import Preview (Dry-Run)</h2>
          </div>
          <SelectNative
            className="w-64"
            value={sourceTab}
            onChange={(e) => {
              setSourceTab(e.target.value as "MYSCHEME" | "MAHARASHTRA_GR");
              setPreviewError(null);
              setPreviewResult(null);
            }}
          >
            <option value="MYSCHEME">myScheme Official JSON Payload</option>
            <option value="MAHARASHTRA_GR">
              Maharashtra GR Manual Registration
            </option>
          </SelectNative>
        </div>

        {sourceTab === "MYSCHEME" ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs text-ink-muted">
                Paste an authorized myScheme API payload (validates against documented schema) or use the clearly labelled development fixture.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setMySchemeJson(JSON.stringify(SAMPLE_MYSCHEME_FIXTURE, null, 2))
                }
              >
                Reset Dev Fixture
              </Button>
            </div>
            <textarea
              rows={9}
              value={mySchemeJson}
              onChange={(e) => setMySchemeJson(e.target.value)}
              className="w-full rounded-input border border-surface-border bg-surface-sand/40 p-3 font-mono text-xs text-ink"
            />
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold mb-1">
                Official GR Code
              </label>
              <Input value={grCode} onChange={(e) => setGrCode(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">
                Official Maharashtra GR URL (HTTPS)
              </label>
              <Input value={grUrl} onChange={(e) => setGrUrl(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">
                Department (English)
              </label>
              <Input
                value={grDeptEn}
                onChange={(e) => setGrDeptEn(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">
                GR Publication Date (YYYY-MM-DD or UNKNOWN)
              </label>
              <Input
                placeholder="YYYY-MM-DD or UNKNOWN"
                value={grPublishedDate}
                onChange={(e) => setGrPublishedDate(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">
                Original Marathi Title (Authoritative Source)
              </label>
              <Input
                value={grTitleMr}
                onChange={(e) => setGrTitleMr(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">
                English Translation Title (Separate Reviewable Draft)
              </label>
              <Input
                value={grTitleEnDraft}
                onChange={(e) => setGrTitleEnDraft(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">
                Original Marathi Summary
              </label>
              <Input
                value={grSummaryMr}
                onChange={(e) => setGrSummaryMr(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">
                English Draft Summary (Unreviewed)
              </label>
              <Input
                value={grSummaryEnDraft}
                onChange={(e) => setGrSummaryEnDraft(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">
                Application Deadlines (or UNKNOWN)
              </label>
              <Input
                value={grDeadlines}
                onChange={(e) => setGrDeadlines(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">
                Exclusion Conditions (semicolon-separated or UNKNOWN)
              </label>
              <Input
                value={grExclusions}
                onChange={(e) => setGrExclusions(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">
                Official Helpline (or UNKNOWN)
              </label>
              <Input
                value={grHelpline}
                onChange={(e) => setGrHelpline(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">
                Upload Official GR Document (.pdf, .txt, .md for hash & extract)
              </label>
              <input
                type="file"
                accept=".pdf,.txt,.md"
                onChange={handleGrFileUpload}
                className="block w-full text-xs text-ink file:mr-3 file:py-2 file:px-3 file:rounded-input file:border file:border-surface-border file:bg-surface-sand file:text-xs file:font-semibold"
              />
              {grFileName && (
                <p className="text-[11px] text-ink-muted mt-1 break-all">
                  Attached: <strong>{grFileName}</strong>
                  {grFileHash ? ` · SHA-256: ${grFileHash.slice(0, 16)}...` : ""}
                </p>
              )}
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">
                GR Document Text Extract / Marathi Clauses for Steward Review
              </label>
              <textarea
                rows={4}
                value={grTextExtract}
                onChange={(e) => setGrTextExtract(e.target.value)}
                placeholder="Paste extracted clauses from official Maharashtra GR PDF (or upload a .txt/.md extract above)..."
                className="w-full rounded-input border border-surface-border bg-surface-sand/40 p-2.5 text-xs text-ink"
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="primary" onClick={runPreview}>
            <Play className="w-4 h-4" />
            <span>Validate, Map & Check Duplicates</span>
          </Button>
          {previewResult && (
            <Button
              type="button"
              variant="outline"
              disabled={staging}
              onClick={() => void stageAsUnverified()}
            >
              <Database className="w-4 h-4" />
              <span>
                {staging ? "Staging to PostgreSQL..." : "Stage as Imported — Not Verified"}
              </span>
            </Button>
          )}
        </div>

        {/* Error Reporting */}
        {previewError && (
          <Card className="p-3.5 border-brand-terracotta bg-brand-terracotta-soft/40 text-xs text-brand-terracotta flex items-start gap-2">
            <FileWarning className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Validation / Source Policy Error</p>
              <p>{previewError}</p>
            </div>
          </Card>
        )}

        {/* Preview & Duplicate Detection Results */}
        {previewResult && (
          <div className="grid gap-4 md:grid-cols-2 pt-2 border-t border-surface-border">
            <Card className="p-4 bg-surface-sand/40 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-brand-teal uppercase">
                  Normalized Record Preview
                </span>
                <span className="px-2 py-0.5 rounded-full bg-surface-muted font-bold">
                  Imported — Not Verified
                </span>
              </div>
              <p className="font-bold text-sm text-ink">
                {previewResult.normalized.name.en}
              </p>
              <p className="text-ink-muted">
                Marathi: {previewResult.normalized.name.mr}
              </p>
              <p>
                <strong>External ID:</strong>{" "}
                {previewResult.normalized.externalSchemeId}
              </p>
              <p>
                <strong>Jurisdiction:</strong>{" "}
                {previewResult.normalized.jurisdiction.level}{" "}
                {previewResult.normalized.jurisdiction.stateCode ?? ""}
              </p>
              <p>
                <strong>Official URL:</strong>{" "}
                {previewResult.normalized.provenance.sourceUrl}
              </p>
              <p>
                <strong>Authoritative Lang:</strong>{" "}
                {previewResult.normalized.provenance.authoritativeLanguage.toUpperCase()}
                {previewResult.normalized.provenance.translationReviewRequired
                  ? " (Translations pending human review)"
                  : ""}
              </p>
              {previewResult.normalized.structuredExtraction && (
                <div className="pt-2 border-t border-surface-border/70 space-y-1">
                  <p className="font-bold text-ink">
                    Missing / Unconfirmed Fields (
                    {
                      computeMissingExtractionFields(
                        previewResult.normalized.structuredExtraction
                      ).length
                    }
                    ):
                  </p>
                  <p className="text-[11px] text-[#8C5A00]">
                    {computeMissingExtractionFields(
                      previewResult.normalized.structuredExtraction
                    ).join(", ") || "None"}
                  </p>
                </div>
              )}
            </Card>

            <Card className="p-4 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold uppercase text-ink">
                <ShieldAlert className="w-4 h-4 text-brand-teal" />
                <span>Duplicate Detection Result</span>
              </div>
              <p>
                <strong>Decision:</strong>{" "}
                <span className="font-bold text-brand-teal">
                  {previewResult.dedup.decision}
                </span>
              </p>
              <p className="text-ink-muted">{previewResult.dedup.reason}</p>
              {previewResult.dedup.primaryMatch && (
                <p>
                  <strong>Matched Scheme:</strong>{" "}
                  {previewResult.dedup.primaryMatch.slug} (via{" "}
                  {previewResult.dedup.primaryMatch.matchedBy}, confidence{" "}
                  {Math.round(previewResult.dedup.primaryMatch.confidence * 100)}%)
                </p>
              )}
              <p>
                <strong>Requires New Version:</strong>{" "}
                {previewResult.dedup.requiresNewVersion ? "Yes (protects VERIFIED version)" : "No"}
              </p>

              {(() => {
                const aiReport = verifyNormalizedScheme(previewResult.normalized);
                const badge = getClassificationBadge(aiReport.classification);
                return (
                  <div className="pt-2 border-t border-surface-border space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-bold text-ink">
                        AI Pre-Verification Score: {aiReport.confidence.overallScore}/100
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${badge.className}`}>
                        {badge.shortLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted">{aiReport.aiSummary}</p>
                  </div>
                );
              })()}
            </Card>
          </div>
        )}
      </Card>

      {/* Imported & Verification Queue */}
      <Card className="overflow-hidden">
        <div className="p-4 border-b border-surface-border flex items-center justify-between">
          <h2 className="font-bold text-lg text-ink">
            Database Scheme Verification Queue & Status Labels
          </h2>
          <span className="text-xs text-ink-muted">
            {dbLoadError
              ? dbLoadError
              : `${dbSchemes.length} records in database`}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-surface-sand border-b border-surface-border text-xs uppercase text-ink-muted">
                <th className="py-3 px-4 font-bold">Scheme</th>
                <th className="py-3 px-4 font-bold">Verification Status</th>
                <th className="py-3 px-4 font-bold">Portal & Version</th>
                <th className="py-3 px-4 font-bold">Source Author</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border/70">
              {dbSchemes.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 px-4 text-center text-xs text-ink-muted">
                    {dbLoadError
                      ? "Database not connected — Dry-Run Preview & Official Source Inventory remain available above."
                      : "No schemes currently stored in database."}
                  </td>
                </tr>
              ) : (
                dbSchemes.map((sch) => {
                  const badge = getAdminVerificationBadge(
                    sch.verificationState as VerificationState
                  );
                  return (
                    <tr key={sch.id} className="hover:bg-surface-sand/40">
                      <td className="py-3 px-4">
                        <p className="font-bold text-ink">{sch.nameEn}</p>
                        <p className="text-xs text-ink-muted">{sch.slug}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs font-bold px-2.5 py-0.5 rounded-full inline-block ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-ink-muted">
                        {sch.officialPortalUrl || "—"} · {sch.latestVersionNo ?? "v1.0"}
                      </td>
                      <td className="py-3 px-4 text-xs text-ink-muted">
                        {sch.createdBy}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Import History & Sync Log */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 text-brand-teal" />
          <h2 className="font-bold text-lg text-ink">
            Session Sync & Import Preview History
          </h2>
        </div>
        {history.length === 0 ? (
          <p className="text-sm text-ink-muted">
            No preview or staging runs executed in this session yet.
          </p>
        ) : (
          <div className="space-y-2">
            {history.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-input border border-surface-border text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <span className="font-bold text-ink">
                    [{item.sourceSystem}] {item.schemeName}
                  </span>
                  <span className="text-ink-muted ml-2">
                    ({item.externalSchemeId})
                  </span>
                  {item.errorMessage && (
                    <p className="text-brand-terracotta mt-0.5">
                      {item.errorMessage}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-surface-sand font-bold">
                    {item.mode} · {item.decision}
                  </span>
                  <span className="text-ink-muted">{item.timestamp}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
