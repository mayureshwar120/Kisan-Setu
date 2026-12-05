import type { SectorSlug } from "@/types/domain";
import {
  computeMissingExtractionFields,
  type AcquisitionLifecycleStage,
  type FieldExtractionItem,
  type StructuredFieldExtraction,
} from "./extraction";

export type InventoryJurisdiction = "CENTRAL" | "MAHARASHTRA";

export type CentralTargetCategory =
  | "Agriculture & Farmer Welfare"
  | "Income Support"
  | "Crop Insurance"
  | "Agricultural Infrastructure"
  | "Irrigation"
  | "Soil Health"
  | "Agricultural Mechanization"
  | "Livestock & Dairy"
  | "Fisheries"
  | "Horticulture";

export type MaharashtraTargetCategory =
  | "State Agriculture Schemes"
  | "Farmer Financial Assistance"
  | "Crop Insurance & Relief"
  | "Irrigation Subsidies"
  | "Farm Equipment Subsidies"
  | "Horticulture Assistance"
  | "Livestock & Allied Assistance"
  | "Maharashtra Farmer Welfare";

export type InventoryCategory = CentralTargetCategory | MaharashtraTargetCategory;

export interface SourceInventoryEntry {
  id: string;
  externalSchemeIdHint: string;
  schemeName: {
    en: string;
    hi?: string;
    mr?: string;
  };
  category: InventoryCategory;
  sectorSlug: SectorSlug;
  jurisdiction: InventoryJurisdiction;
  responsibleMinistryOrDepartment: string;
  officialSchemeUrl: string;
  officialGuidelineUrl: string | "UNKNOWN";
  publicationDate: string | "UNKNOWN";
  lastUpdatedDate: string | "UNKNOWN";
  sourceLanguage: "en" | "mr" | "en/hi" | "mr/en";
  sourceDocumentType: "PORTAL" | "GUIDELINE" | "GAZETTE" | "CIRCULAR" | "OPEN_DATA";
  sourceSystemRecommendation: "MYSCHEME" | "MAHARASHTRA_GR";
  retrievalDate: string;
  acquisitionStatus: AcquisitionLifecycleStage;
  verificationStatus: "UNVERIFIED" | "UNDER_REVIEW" | "VERIFIED";
  translationStatus: {
    mrOriginalPreserved: boolean;
    enStatus: "AVAILABLE_UNREVIEWED" | "REVIEWED" | "MISSING";
    hiStatus: "AVAILABLE_UNREVIEWED" | "REVIEWED" | "MISSING";
  };
  extraction: StructuredFieldExtraction;
}

const RETRIEVED_DATE = "2026-12-05";

function knownField(
  value: string | string[],
  sourceEvidence: string
): FieldExtractionItem {
  return {
    value,
    isUnknown: false,
    sourceEvidence,
    extractedAt: RETRIEVED_DATE,
  };
}

function unknownField(sourceEvidence: string): FieldExtractionItem {
  return {
    value: "UNKNOWN",
    isUnknown: true,
    sourceEvidence,
    extractedAt: RETRIEVED_DATE,
  };
}

/**
 * Structured inventory of authentic Central & Maharashtra agricultural schemes
 * mapped strictly to official .gov.in / .nic.in portals.
 * Any unconfirmed field (deadlines, exact GR dates, exclusions, detailed rules)
 * is recorded explicitly as "UNKNOWN" until primary guideline/API verification.
 */
export const OFFICIAL_SOURCE_INVENTORY: SourceInventoryEntry[] = [
  // =========================================================================
  // CENTRAL GOVERNMENT SCHEMES (10 Target Categories)
  // =========================================================================
  {
    id: "inv-cen-pmkisan",
    externalSchemeIdHint: "PM-KISAN",
    schemeName: {
      en: "Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)",
      hi: "प्रधानमंत्री किसान सम्मान निधि (PM-KISAN)",
      mr: "प्रधानमंत्री किसान सन्मान निधी (PM-KISAN)",
    },
    category: "Income Support",
    sectorSlug: "income-support",
    jurisdiction: "CENTRAL",
    responsibleMinistryOrDepartment:
      "Department of Agriculture & Farmers Welfare, Ministry of Agriculture & Farmers Welfare, GoI",
    officialSchemeUrl: "https://pmkisan.gov.in/",
    officialGuidelineUrl: "https://pmkisan.gov.in/",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "en/hi",
    sourceDocumentType: "PORTAL",
    sourceSystemRecommendation: "MYSCHEME",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: false,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "AVAILABLE_UNREVIEWED",
    },
    extraction: {
      schemeName: knownField("Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)", "https://pmkisan.gov.in/"),
      shortDescription: knownField(
        "Central Sector income support scheme providing ₹6,000 per year in three ₹2,000 installments via Direct Benefit Transfer.",
        "https://pmkisan.gov.in/"
      ),
      detailedDescription: unknownField("https://pmkisan.gov.in/"),
      benefits: knownField(
        ["₹6,000 per year in three equal installments of ₹2,000 every four months"],
        "https://pmkisan.gov.in/"
      ),
      eligibilityCriteria: knownField(
        ["Cultivable landholding farmer families subject to exclusion criteria"],
        "https://pmkisan.gov.in/"
      ),
      exclusionConditions: unknownField("https://pmkisan.gov.in/"),
      requiredDocuments: unknownField("https://pmkisan.gov.in/"),
      applicationProcedure: unknownField("https://pmkisan.gov.in/"),
      applicationDeadlines: unknownField("https://pmkisan.gov.in/"),
      benefitAmountOrSubsidy: knownField("₹6,000 per year", "https://pmkisan.gov.in/"),
      department: knownField(
        "Ministry of Agriculture & Farmers Welfare, GoI",
        "https://pmkisan.gov.in/"
      ),
      applicableGeography: knownField("All India (Central)", "https://pmkisan.gov.in/"),
      officialApplicationPortal: knownField("https://pmkisan.gov.in/", "https://pmkisan.gov.in/"),
      helplineDetails: unknownField("https://pmkisan.gov.in/"),
      sourceReferences: knownField(
        ["https://pmkisan.gov.in/", "https://www.myscheme.gov.in/"],
        "https://pmkisan.gov.in/"
      ),
    },
  },
  {
    id: "inv-cen-pmfby",
    externalSchemeIdHint: "PMFBY",
    schemeName: {
      en: "Pradhan Mantri Fasal Bima Yojana (PMFBY)",
      hi: "प्रधानमंत्री फसल बीमा योजना (PMFBY)",
    },
    category: "Crop Insurance",
    sectorSlug: "crop-insurance",
    jurisdiction: "CENTRAL",
    responsibleMinistryOrDepartment:
      "Department of Agriculture & Farmers Welfare, Ministry of Agriculture & Farmers Welfare, GoI",
    officialSchemeUrl: "https://pmfby.gov.in/",
    officialGuidelineUrl: "https://pmfby.gov.in/",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "en/hi",
    sourceDocumentType: "PORTAL",
    sourceSystemRecommendation: "MYSCHEME",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: false,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "AVAILABLE_UNREVIEWED",
    },
    extraction: {
      schemeName: knownField("Pradhan Mantri Fasal Bima Yojana (PMFBY)", "https://pmfby.gov.in/"),
      shortDescription: knownField(
        "Comprehensive crop insurance covering non-preventable natural risks from pre-sowing to post-harvest.",
        "https://pmfby.gov.in/"
      ),
      detailedDescription: unknownField("https://pmfby.gov.in/"),
      benefits: knownField(
        ["Subsidized farmer premium (2% Kharif, 1.5% Rabi, 5% commercial/horticultural crops)"],
        "https://www.myscheme.gov.in/"
      ),
      eligibilityCriteria: unknownField("https://pmfby.gov.in/"),
      exclusionConditions: unknownField("https://pmfby.gov.in/"),
      requiredDocuments: unknownField("https://pmfby.gov.in/"),
      applicationProcedure: unknownField("https://pmfby.gov.in/"),
      applicationDeadlines: unknownField("https://pmfby.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://pmfby.gov.in/"),
      department: knownField("Ministry of Agriculture & Farmers Welfare, GoI", "https://pmfby.gov.in/"),
      applicableGeography: knownField("Notified States & Crops (Central/State)", "https://pmfby.gov.in/"),
      officialApplicationPortal: knownField("https://pmfby.gov.in/", "https://pmfby.gov.in/"),
      helplineDetails: unknownField("https://pmfby.gov.in/"),
      sourceReferences: knownField(
        ["https://pmfby.gov.in/", "https://www.myscheme.gov.in/"],
        "https://pmfby.gov.in/"
      ),
    },
  },
  {
    id: "inv-cen-aif",
    externalSchemeIdHint: "AIF",
    schemeName: {
      en: "Agriculture Infrastructure Fund (AIF)",
      hi: "कृषि अवसंरचना कोष (AIF)",
    },
    category: "Agricultural Infrastructure",
    sectorSlug: "marketing-storage",
    jurisdiction: "CENTRAL",
    responsibleMinistryOrDepartment:
      "Department of Agriculture & Farmers Welfare, Ministry of Agriculture & Farmers Welfare, GoI",
    officialSchemeUrl: "https://agriinfra.dac.gov.in/",
    officialGuidelineUrl: "https://agriinfra.dac.gov.in/",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "en",
    sourceDocumentType: "PORTAL",
    sourceSystemRecommendation: "MYSCHEME",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: false,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField("Agriculture Infrastructure Fund (AIF)", "https://agriinfra.dac.gov.in/"),
      shortDescription: knownField(
        "Medium-to-long term debt financing facility for post-harvest management infrastructure and community farming assets.",
        "https://agriinfra.dac.gov.in/"
      ),
      detailedDescription: unknownField("https://agriinfra.dac.gov.in/"),
      benefits: knownField(
        ["Interest subvention and credit guarantee support for post-harvest infrastructure projects"],
        "https://agriinfra.dac.gov.in/"
      ),
      eligibilityCriteria: unknownField("https://agriinfra.dac.gov.in/"),
      exclusionConditions: unknownField("https://agriinfra.dac.gov.in/"),
      requiredDocuments: unknownField("https://agriinfra.dac.gov.in/"),
      applicationProcedure: unknownField("https://agriinfra.dac.gov.in/"),
      applicationDeadlines: unknownField("https://agriinfra.dac.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://agriinfra.dac.gov.in/"),
      department: knownField("Ministry of Agriculture & Farmers Welfare, GoI", "https://agriinfra.dac.gov.in/"),
      applicableGeography: knownField("All India (Central)", "https://agriinfra.dac.gov.in/"),
      officialApplicationPortal: knownField("https://agriinfra.dac.gov.in/", "https://agriinfra.dac.gov.in/"),
      helplineDetails: unknownField("https://agriinfra.dac.gov.in/"),
      sourceReferences: knownField(["https://agriinfra.dac.gov.in/"], "https://agriinfra.dac.gov.in/"),
    },
  },
  {
    id: "inv-cen-pmksy-pdmc",
    externalSchemeIdHint: "PMKSY-PDMC",
    schemeName: {
      en: "Pradhan Mantri Krishi Sinchayee Yojana — Per Drop More Crop (PMKSY-PDMC)",
      hi: "प्रधानमंत्री कृषि सिंचाई योजना — प्रति बूंद अधिक फसल",
    },
    category: "Irrigation",
    sectorSlug: "irrigation",
    jurisdiction: "CENTRAL",
    responsibleMinistryOrDepartment:
      "Department of Agriculture & Farmers Welfare, Ministry of Agriculture & Farmers Welfare, GoI",
    officialSchemeUrl: "https://pmksy.gov.in/",
    officialGuidelineUrl: "https://www.myscheme.gov.in/",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "en",
    sourceDocumentType: "PORTAL",
    sourceSystemRecommendation: "MYSCHEME",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: false,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField(
        "Pradhan Mantri Krishi Sinchayee Yojana — Per Drop More Crop",
        "https://pmksy.gov.in/"
      ),
      shortDescription: knownField(
        "Promotes farm-level water-use efficiency through drip and sprinkler micro-irrigation systems.",
        "https://www.myscheme.gov.in/"
      ),
      detailedDescription: unknownField("https://pmksy.gov.in/"),
      benefits: knownField(
        ["Financial assistance / subsidy for drip and sprinkler irrigation systems"],
        "https://www.myscheme.gov.in/"
      ),
      eligibilityCriteria: unknownField("https://pmksy.gov.in/"),
      exclusionConditions: unknownField("https://pmksy.gov.in/"),
      requiredDocuments: unknownField("https://pmksy.gov.in/"),
      applicationProcedure: unknownField("https://pmksy.gov.in/"),
      applicationDeadlines: unknownField("https://pmksy.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://pmksy.gov.in/"),
      department: knownField("Ministry of Agriculture & Farmers Welfare, GoI", "https://pmksy.gov.in/"),
      applicableGeography: knownField("All India (Implemented via States)", "https://pmksy.gov.in/"),
      officialApplicationPortal: knownField("https://pmksy.gov.in/", "https://pmksy.gov.in/"),
      helplineDetails: unknownField("https://pmksy.gov.in/"),
      sourceReferences: knownField(
        ["https://pmksy.gov.in/", "https://www.myscheme.gov.in/"],
        "https://pmksy.gov.in/"
      ),
    },
  },
  {
    id: "inv-cen-shc",
    externalSchemeIdHint: "SHC",
    schemeName: {
      en: "Soil Health Card (SHC) Scheme",
      hi: "मृदा स्वास्थ्य कार्ड योजना",
    },
    category: "Soil Health",
    sectorSlug: "soil-inputs",
    jurisdiction: "CENTRAL",
    responsibleMinistryOrDepartment:
      "Department of Agriculture & Farmers Welfare, Ministry of Agriculture & Farmers Welfare, GoI",
    officialSchemeUrl: "https://soilhealth.dac.gov.in/",
    officialGuidelineUrl: "https://soilhealth.dac.gov.in/",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "en/hi",
    sourceDocumentType: "PORTAL",
    sourceSystemRecommendation: "MYSCHEME",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: false,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "AVAILABLE_UNREVIEWED",
    },
    extraction: {
      schemeName: knownField("Soil Health Card (SHC) Scheme", "https://soilhealth.dac.gov.in/"),
      shortDescription: knownField(
        "Provides soil testing-based crop-wise nutrient and fertilizer recommendations to farmers.",
        "https://soilhealth.dac.gov.in/"
      ),
      detailedDescription: unknownField("https://soilhealth.dac.gov.in/"),
      benefits: knownField(
        ["Soil nutrient analysis and crop-wise dosage recommendations"],
        "https://soilhealth.dac.gov.in/"
      ),
      eligibilityCriteria: unknownField("https://soilhealth.dac.gov.in/"),
      exclusionConditions: unknownField("https://soilhealth.dac.gov.in/"),
      requiredDocuments: unknownField("https://soilhealth.dac.gov.in/"),
      applicationProcedure: unknownField("https://soilhealth.dac.gov.in/"),
      applicationDeadlines: unknownField("https://soilhealth.dac.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://soilhealth.dac.gov.in/"),
      department: knownField("Ministry of Agriculture & Farmers Welfare, GoI", "https://soilhealth.dac.gov.in/"),
      applicableGeography: knownField("All India (Central)", "https://soilhealth.dac.gov.in/"),
      officialApplicationPortal: knownField("https://soilhealth.dac.gov.in/", "https://soilhealth.dac.gov.in/"),
      helplineDetails: unknownField("https://soilhealth.dac.gov.in/"),
      sourceReferences: knownField(
        ["https://soilhealth.dac.gov.in/", "https://www.myscheme.gov.in/"],
        "https://soilhealth.dac.gov.in/"
      ),
    },
  },
  {
    id: "inv-cen-smam",
    externalSchemeIdHint: "SMAM",
    schemeName: {
      en: "Sub-Mission on Agricultural Mechanization (SMAM)",
      hi: "कृषि मशीनीकरण उप-मिशन (SMAM)",
    },
    category: "Agricultural Mechanization",
    sectorSlug: "mechanization",
    jurisdiction: "CENTRAL",
    responsibleMinistryOrDepartment:
      "Department of Agriculture & Farmers Welfare, Ministry of Agriculture & Farmers Welfare, GoI",
    officialSchemeUrl: "https://agrimachinery.nic.in/",
    officialGuidelineUrl: "https://agrimachinery.nic.in/",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "en",
    sourceDocumentType: "PORTAL",
    sourceSystemRecommendation: "MYSCHEME",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: false,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField(
        "Sub-Mission on Agricultural Mechanization (SMAM)",
        "https://agrimachinery.nic.in/"
      ),
      shortDescription: knownField(
        "Financial assistance for purchasing agricultural machinery, establishing Custom Hiring Centres (CHCs), and farm machinery banks.",
        "https://agrimachinery.nic.in/"
      ),
      detailedDescription: unknownField("https://agrimachinery.nic.in/"),
      benefits: knownField(
        ["Subsidies for farm equipment purchase and Custom Hiring Centres"],
        "https://www.myscheme.gov.in/"
      ),
      eligibilityCriteria: unknownField("https://agrimachinery.nic.in/"),
      exclusionConditions: unknownField("https://agrimachinery.nic.in/"),
      requiredDocuments: unknownField("https://agrimachinery.nic.in/"),
      applicationProcedure: unknownField("https://agrimachinery.nic.in/"),
      applicationDeadlines: unknownField("https://agrimachinery.nic.in/"),
      benefitAmountOrSubsidy: unknownField("https://agrimachinery.nic.in/"),
      department: knownField("Ministry of Agriculture & Farmers Welfare, GoI", "https://agrimachinery.nic.in/"),
      applicableGeography: knownField("All India (Implemented via States)", "https://agrimachinery.nic.in/"),
      officialApplicationPortal: knownField("https://agrimachinery.nic.in/", "https://agrimachinery.nic.in/"),
      helplineDetails: unknownField("https://agrimachinery.nic.in/"),
      sourceReferences: knownField(
        ["https://agrimachinery.nic.in/", "https://www.myscheme.gov.in/"],
        "https://agrimachinery.nic.in/"
      ),
    },
  },
  {
    id: "inv-cen-nlm",
    externalSchemeIdHint: "NLM",
    schemeName: {
      en: "National Livestock Mission (NLM)",
      hi: "राष्ट्रीय पशुधन मिशन (NLM)",
    },
    category: "Livestock & Dairy",
    sectorSlug: "animal-husbandry",
    jurisdiction: "CENTRAL",
    responsibleMinistryOrDepartment:
      "Department of Animal Husbandry & Dairying (DAHD), Ministry of Fisheries, Animal Husbandry & Dairying, GoI",
    officialSchemeUrl: "https://dahd.gov.in/",
    officialGuidelineUrl: "https://dahd.gov.in/",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "en",
    sourceDocumentType: "PORTAL",
    sourceSystemRecommendation: "MYSCHEME",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: false,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField("National Livestock Mission (NLM)", "https://dahd.gov.in/"),
      shortDescription: knownField(
        "Supports livestock entrepreneurship, breed improvement (poultry, sheep, goat, piggery), and feed/fodder development.",
        "https://dahd.gov.in/"
      ),
      detailedDescription: unknownField("https://dahd.gov.in/"),
      benefits: knownField(
        ["Capital subsidies to individuals, FPOs, SHGs, and JLGs for livestock ventures"],
        "https://dahd.gov.in/"
      ),
      eligibilityCriteria: unknownField("https://dahd.gov.in/"),
      exclusionConditions: unknownField("https://dahd.gov.in/"),
      requiredDocuments: unknownField("https://dahd.gov.in/"),
      applicationProcedure: unknownField("https://dahd.gov.in/"),
      applicationDeadlines: unknownField("https://dahd.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://dahd.gov.in/"),
      department: knownField("Department of Animal Husbandry & Dairying, GoI", "https://dahd.gov.in/"),
      applicableGeography: knownField("All India (Central)", "https://dahd.gov.in/"),
      officialApplicationPortal: knownField("https://dahd.gov.in/", "https://dahd.gov.in/"),
      helplineDetails: unknownField("https://dahd.gov.in/"),
      sourceReferences: knownField(["https://dahd.gov.in/"], "https://dahd.gov.in/"),
    },
  },
  {
    id: "inv-cen-rgm",
    externalSchemeIdHint: "RGM",
    schemeName: {
      en: "Rashtriya Gokul Mission (RGM)",
      hi: "राष्ट्रीय गोकुल मिशन (RGM)",
    },
    category: "Livestock & Dairy",
    sectorSlug: "animal-husbandry",
    jurisdiction: "CENTRAL",
    responsibleMinistryOrDepartment:
      "Department of Animal Husbandry & Dairying (DAHD), Ministry of Fisheries, Animal Husbandry & Dairying, GoI",
    officialSchemeUrl: "https://dahd.gov.in/",
    officialGuidelineUrl: "https://dahd.gov.in/",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "en",
    sourceDocumentType: "PORTAL",
    sourceSystemRecommendation: "MYSCHEME",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: false,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField("Rashtriya Gokul Mission (RGM)", "https://dahd.gov.in/"),
      shortDescription: knownField(
        "Development and conservation of indigenous bovine breeds and genetic upgradation to enhance milk productivity.",
        "https://dahd.gov.in/"
      ),
      detailedDescription: unknownField("https://dahd.gov.in/"),
      benefits: unknownField("https://dahd.gov.in/"),
      eligibilityCriteria: unknownField("https://dahd.gov.in/"),
      exclusionConditions: unknownField("https://dahd.gov.in/"),
      requiredDocuments: unknownField("https://dahd.gov.in/"),
      applicationProcedure: unknownField("https://dahd.gov.in/"),
      applicationDeadlines: unknownField("https://dahd.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://dahd.gov.in/"),
      department: knownField("Department of Animal Husbandry & Dairying, GoI", "https://dahd.gov.in/"),
      applicableGeography: knownField("All India (Central)", "https://dahd.gov.in/"),
      officialApplicationPortal: knownField("https://dahd.gov.in/", "https://dahd.gov.in/"),
      helplineDetails: unknownField("https://dahd.gov.in/"),
      sourceReferences: knownField(["https://dahd.gov.in/"], "https://dahd.gov.in/"),
    },
  },
  {
    id: "inv-cen-pmmsy",
    externalSchemeIdHint: "PMMSY",
    schemeName: {
      en: "Pradhan Mantri Matsya Sampada Yojana (PMMSY)",
      hi: "प्रधानमंत्री मत्स्य संपदा योजना (PMMSY)",
    },
    category: "Fisheries",
    sectorSlug: "animal-husbandry",
    jurisdiction: "CENTRAL",
    responsibleMinistryOrDepartment:
      "Department of Fisheries, Ministry of Fisheries, Animal Husbandry & Dairying, GoI",
    officialSchemeUrl: "https://dof.gov.in/",
    officialGuidelineUrl: "https://dof.gov.in/",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "en",
    sourceDocumentType: "PORTAL",
    sourceSystemRecommendation: "MYSCHEME",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: false,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField("Pradhan Mantri Matsya Sampada Yojana (PMMSY)", "https://dof.gov.in/"),
      shortDescription: knownField(
        "Flagship Blue Revolution scheme supporting sustainable inland and marine fisheries, aquaculture, and post-harvest infrastructure.",
        "https://dof.gov.in/"
      ),
      detailedDescription: unknownField("https://dof.gov.in/"),
      benefits: unknownField("https://dof.gov.in/"),
      eligibilityCriteria: unknownField("https://dof.gov.in/"),
      exclusionConditions: unknownField("https://dof.gov.in/"),
      requiredDocuments: unknownField("https://dof.gov.in/"),
      applicationProcedure: unknownField("https://dof.gov.in/"),
      applicationDeadlines: unknownField("https://dof.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://dof.gov.in/"),
      department: knownField("Department of Fisheries, GoI", "https://dof.gov.in/"),
      applicableGeography: knownField("All India (Central)", "https://dof.gov.in/"),
      officialApplicationPortal: knownField("https://dof.gov.in/", "https://dof.gov.in/"),
      helplineDetails: unknownField("https://dof.gov.in/"),
      sourceReferences: knownField(["https://dof.gov.in/"], "https://dof.gov.in/"),
    },
  },
  {
    id: "inv-cen-midh",
    externalSchemeIdHint: "MIDH",
    schemeName: {
      en: "Mission for Integrated Development of Horticulture (MIDH)",
      hi: "एकीकृत बागवानी विकास मिशन (MIDH)",
    },
    category: "Horticulture",
    sectorSlug: "horticulture",
    jurisdiction: "CENTRAL",
    responsibleMinistryOrDepartment:
      "Department of Agriculture & Farmers Welfare, Ministry of Agriculture & Farmers Welfare, GoI",
    officialSchemeUrl: "https://midh.gov.in/",
    officialGuidelineUrl: "https://midh.gov.in/",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "en",
    sourceDocumentType: "PORTAL",
    sourceSystemRecommendation: "MYSCHEME",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: false,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField(
        "Mission for Integrated Development of Horticulture (MIDH)",
        "https://midh.gov.in/"
      ),
      shortDescription: knownField(
        "Financial and technical assistance for fruits, vegetables, spices, protected cultivation, cold chain, and horticultural tools.",
        "https://midh.gov.in/"
      ),
      detailedDescription: unknownField("https://midh.gov.in/"),
      benefits: unknownField("https://midh.gov.in/"),
      eligibilityCriteria: unknownField("https://midh.gov.in/"),
      exclusionConditions: unknownField("https://midh.gov.in/"),
      requiredDocuments: unknownField("https://midh.gov.in/"),
      applicationProcedure: unknownField("https://midh.gov.in/"),
      applicationDeadlines: unknownField("https://midh.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://midh.gov.in/"),
      department: knownField("Ministry of Agriculture & Farmers Welfare, GoI", "https://midh.gov.in/"),
      applicableGeography: knownField("All India (Implemented via States)", "https://midh.gov.in/"),
      officialApplicationPortal: knownField("https://midh.gov.in/", "https://midh.gov.in/"),
      helplineDetails: unknownField("https://midh.gov.in/"),
      sourceReferences: knownField(["https://midh.gov.in/"], "https://midh.gov.in/"),
    },
  },
  {
    id: "inv-cen-pkvy",
    externalSchemeIdHint: "PKVY",
    schemeName: {
      en: "Paramparagat Krishi Vikas Yojana (PKVY)",
      hi: "परम्परागत कृषि विकास योजना (PKVY)",
    },
    category: "Agriculture & Farmer Welfare",
    sectorSlug: "organic-farming",
    jurisdiction: "CENTRAL",
    responsibleMinistryOrDepartment:
      "Department of Agriculture & Farmers Welfare, Ministry of Agriculture & Farmers Welfare, GoI",
    officialSchemeUrl: "https://pgsindia-ncof.gov.in/",
    officialGuidelineUrl: "https://agriwelfare.gov.in/",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "en",
    sourceDocumentType: "PORTAL",
    sourceSystemRecommendation: "MYSCHEME",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: false,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField(
        "Paramparagat Krishi Vikas Yojana (PKVY)",
        "https://pgsindia-ncof.gov.in/"
      ),
      shortDescription: knownField(
        "Promotes cluster-based organic farming, PGS-India certification, and chemical-free agricultural supply chains.",
        "https://agriwelfare.gov.in/"
      ),
      detailedDescription: unknownField("https://agriwelfare.gov.in/"),
      benefits: unknownField("https://agriwelfare.gov.in/"),
      eligibilityCriteria: unknownField("https://agriwelfare.gov.in/"),
      exclusionConditions: unknownField("https://agriwelfare.gov.in/"),
      requiredDocuments: unknownField("https://agriwelfare.gov.in/"),
      applicationProcedure: unknownField("https://agriwelfare.gov.in/"),
      applicationDeadlines: unknownField("https://agriwelfare.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://agriwelfare.gov.in/"),
      department: knownField("Ministry of Agriculture & Farmers Welfare, GoI", "https://agriwelfare.gov.in/"),
      applicableGeography: knownField("All India (Central)", "https://agriwelfare.gov.in/"),
      officialApplicationPortal: knownField("https://pgsindia-ncof.gov.in/", "https://pgsindia-ncof.gov.in/"),
      helplineDetails: unknownField("https://agriwelfare.gov.in/"),
      sourceReferences: knownField(
        ["https://pgsindia-ncof.gov.in/", "https://agriwelfare.gov.in/"],
        "https://agriwelfare.gov.in/"
      ),
    },
  },
  {
    id: "inv-cen-pmkusum",
    externalSchemeIdHint: "PM-KUSUM",
    schemeName: {
      en: "Pradhan Mantri Kisan Urja Suraksha evam Utthaan Mahabhiyan (PM-KUSUM)",
      hi: "प्रधानमंत्री किसान ऊर्जा सुरक्षा एवं उत्थान महाभियान (PM-KUSUM)",
    },
    category: "Agriculture & Farmer Welfare",
    sectorSlug: "renewable-energy",
    jurisdiction: "CENTRAL",
    responsibleMinistryOrDepartment:
      "Ministry of New and Renewable Energy (MNRE), GoI",
    officialSchemeUrl: "https://pmkusum.mnre.gov.in/",
    officialGuidelineUrl: "https://pmkusum.mnre.gov.in/",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "en",
    sourceDocumentType: "PORTAL",
    sourceSystemRecommendation: "MYSCHEME",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: false,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField("PM-KUSUM", "https://pmkusum.mnre.gov.in/"),
      shortDescription: knownField(
        "Supports standalone and grid-connected solar agriculture pumps and solarization of feeders.",
        "https://pmkusum.mnre.gov.in/"
      ),
      detailedDescription: unknownField("https://pmkusum.mnre.gov.in/"),
      benefits: unknownField("https://pmkusum.mnre.gov.in/"),
      eligibilityCriteria: unknownField("https://pmkusum.mnre.gov.in/"),
      exclusionConditions: unknownField("https://pmkusum.mnre.gov.in/"),
      requiredDocuments: unknownField("https://pmkusum.mnre.gov.in/"),
      applicationProcedure: unknownField("https://pmkusum.mnre.gov.in/"),
      applicationDeadlines: unknownField("https://pmkusum.mnre.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://pmkusum.mnre.gov.in/"),
      department: knownField("Ministry of New & Renewable Energy, GoI", "https://pmkusum.mnre.gov.in/"),
      applicableGeography: knownField("All India (Implemented via State Nodal Agencies)", "https://pmkusum.mnre.gov.in/"),
      officialApplicationPortal: knownField("https://pmkusum.mnre.gov.in/", "https://pmkusum.mnre.gov.in/"),
      helplineDetails: unknownField("https://pmkusum.mnre.gov.in/"),
      sourceReferences: knownField(["https://pmkusum.mnre.gov.in/"], "https://pmkusum.mnre.gov.in/"),
    },
  },
  {
    id: "inv-cen-kcc-miss",
    externalSchemeIdHint: "KCC-MISS",
    schemeName: {
      en: "Kisan Credit Card (KCC) & Modified Interest Subvention Scheme",
      hi: "किसान क्रेडिट कार्ड (KCC) एवं संशोधित ब्याज छूट योजना",
    },
    category: "Agriculture & Farmer Welfare",
    sectorSlug: "credit-finance",
    jurisdiction: "CENTRAL",
    responsibleMinistryOrDepartment:
      "Ministry of Agriculture & Farmers Welfare / Ministry of Finance / NABARD, GoI",
    officialSchemeUrl: "https://www.myscheme.gov.in/",
    officialGuidelineUrl: "https://agriwelfare.gov.in/",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "en",
    sourceDocumentType: "PORTAL",
    sourceSystemRecommendation: "MYSCHEME",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: false,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField(
        "Kisan Credit Card (KCC) & Modified Interest Subvention Scheme",
        "https://www.myscheme.gov.in/"
      ),
      shortDescription: knownField(
        "Provides short-term crop & allied working-capital credit with interest subvention for prompt repayment.",
        "https://agriwelfare.gov.in/"
      ),
      detailedDescription: unknownField("https://agriwelfare.gov.in/"),
      benefits: unknownField("https://agriwelfare.gov.in/"),
      eligibilityCriteria: unknownField("https://agriwelfare.gov.in/"),
      exclusionConditions: unknownField("https://agriwelfare.gov.in/"),
      requiredDocuments: unknownField("https://agriwelfare.gov.in/"),
      applicationProcedure: unknownField("https://agriwelfare.gov.in/"),
      applicationDeadlines: unknownField("https://agriwelfare.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://agriwelfare.gov.in/"),
      department: knownField(
        "Ministry of Agriculture & Farmers Welfare / NABARD",
        "https://agriwelfare.gov.in/"
      ),
      applicableGeography: knownField("All India (Central)", "https://agriwelfare.gov.in/"),
      officialApplicationPortal: knownField("https://www.myscheme.gov.in/", "https://www.myscheme.gov.in/"),
      helplineDetails: unknownField("https://agriwelfare.gov.in/"),
      sourceReferences: knownField(
        ["https://www.myscheme.gov.in/", "https://agriwelfare.gov.in/"],
        "https://www.myscheme.gov.in/"
      ),
    },
  },

  // =========================================================================
  // MAHARASHTRA GOVERNMENT SCHEMES (8 Target Categories)
  // =========================================================================
  {
    id: "inv-mh-nsmny",
    externalSchemeIdHint: "MH-NSMNY",
    schemeName: {
      en: "Namo Shetkari Mahasanman Nidhi Yojana (NSMNY)",
      hi: "नमो शेतकरी महासम्मान निधि योजना",
      mr: "नमो शेतकरी महासन्मान निधी योजना",
    },
    category: "Farmer Financial Assistance",
    sectorSlug: "income-support",
    jurisdiction: "MAHARASHTRA",
    responsibleMinistryOrDepartment:
      "Department of Agriculture, Government of Maharashtra",
    officialSchemeUrl: "https://mahadbt.maharashtra.gov.in/",
    officialGuidelineUrl: "https://gr.maharashtra.gov.in/1145/Government-Resolutions",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "mr/en",
    sourceDocumentType: "GAZETTE",
    sourceSystemRecommendation: "MAHARASHTRA_GR",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: true,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "AVAILABLE_UNREVIEWED",
    },
    extraction: {
      schemeName: knownField(
        "नमो शेतकरी महासन्मान निधी योजना (Namo Shetkari Mahasanman Nidhi Yojana)",
        "https://mahadbt.maharashtra.gov.in/"
      ),
      shortDescription: knownField(
        "Maharashtra state financial assistance supplementing PM-KISAN for eligible landholding farmers via DBT.",
        "https://mahadbt.maharashtra.gov.in/"
      ),
      detailedDescription: unknownField("https://gr.maharashtra.gov.in/1145/Government-Resolutions"),
      benefits: unknownField("https://mahadbt.maharashtra.gov.in/"),
      eligibilityCriteria: unknownField("https://mahadbt.maharashtra.gov.in/"),
      exclusionConditions: unknownField("https://gr.maharashtra.gov.in/1145/Government-Resolutions"),
      requiredDocuments: unknownField("https://mahadbt.maharashtra.gov.in/"),
      applicationProcedure: knownField(
        ["Apply/verify under Farmer Schemes on MahaDBT Farmer Portal"],
        "https://mahadbt.maharashtra.gov.in/"
      ),
      applicationDeadlines: unknownField("https://mahadbt.maharashtra.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://mahadbt.maharashtra.gov.in/"),
      department: knownField(
        "Department of Agriculture, Government of Maharashtra",
        "https://mahadbt.maharashtra.gov.in/"
      ),
      applicableGeography: knownField("Maharashtra", "https://mahadbt.maharashtra.gov.in/"),
      officialApplicationPortal: knownField(
        "https://mahadbt.maharashtra.gov.in/",
        "https://mahadbt.maharashtra.gov.in/"
      ),
      helplineDetails: unknownField("https://mahadbt.maharashtra.gov.in/"),
      sourceReferences: knownField(
        [
          "https://mahadbt.maharashtra.gov.in/",
          "https://gr.maharashtra.gov.in/1145/Government-Resolutions",
        ],
        "https://mahadbt.maharashtra.gov.in/"
      ),
    },
  },
  {
    id: "inv-mh-gopinath-munde",
    externalSchemeIdHint: "MH-GMSASY",
    schemeName: {
      en: "Gopinath Munde Shetkari Apghat Suraksha Sanugrah Anudan Yojana",
      mr: "गोपीनाथ मुंडे शेतकरी अपघात सुरक्षा सानुग्रह अनुदान योजना",
    },
    category: "Crop Insurance & Relief",
    sectorSlug: "disaster-relief",
    jurisdiction: "MAHARASHTRA",
    responsibleMinistryOrDepartment:
      "Department of Agriculture, Government of Maharashtra",
    officialSchemeUrl: "https://mahadbt.maharashtra.gov.in/",
    officialGuidelineUrl: "https://krishi.maharashtra.gov.in/",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "mr/en",
    sourceDocumentType: "GAZETTE",
    sourceSystemRecommendation: "MAHARASHTRA_GR",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: true,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField(
        "गोपीनाथ मुंडे शेतकरी अपघात सुरक्षा सानुग्रह अनुदान योजना",
        "https://krishi.maharashtra.gov.in/"
      ),
      shortDescription: knownField(
        "Ex-gratia accident financial assistance for registered Maharashtra farmers (7/12 landholders and family members aged 10–75).",
        "https://krishi.maharashtra.gov.in/"
      ),
      detailedDescription: unknownField("https://krishi.maharashtra.gov.in/"),
      benefits: knownField(
        [
          "₹2,00,000 for accidental death or loss of two limbs/eyes",
          "₹1,00,000 for loss of one limb or one eye",
        ],
        "https://krishi.maharashtra.gov.in/"
      ),
      eligibilityCriteria: knownField(
        ["Registered 7/12 landholders and eligible family members aged 10 to 75 years in Maharashtra"],
        "https://krishi.maharashtra.gov.in/"
      ),
      exclusionConditions: unknownField("https://krishi.maharashtra.gov.in/"),
      requiredDocuments: unknownField("https://mahadbt.maharashtra.gov.in/"),
      applicationProcedure: unknownField("https://mahadbt.maharashtra.gov.in/"),
      applicationDeadlines: unknownField("https://mahadbt.maharashtra.gov.in/"),
      benefitAmountOrSubsidy: knownField("₹1,00,000 – ₹2,00,000", "https://krishi.maharashtra.gov.in/"),
      department: knownField(
        "Department of Agriculture, Government of Maharashtra",
        "https://krishi.maharashtra.gov.in/"
      ),
      applicableGeography: knownField("Maharashtra", "https://krishi.maharashtra.gov.in/"),
      officialApplicationPortal: knownField(
        "https://mahadbt.maharashtra.gov.in/",
        "https://mahadbt.maharashtra.gov.in/"
      ),
      helplineDetails: unknownField("https://krishi.maharashtra.gov.in/"),
      sourceReferences: knownField(
        ["https://mahadbt.maharashtra.gov.in/", "https://krishi.maharashtra.gov.in/"],
        "https://krishi.maharashtra.gov.in/"
      ),
    },
  },
  {
    id: "inv-mh-cm-sashwat-sinchan",
    externalSchemeIdHint: "MH-CMSAIS",
    schemeName: {
      en: "Chief Minister Sustainable Agriculture Irrigation Scheme",
      mr: "मुख्यमंत्री शाश्वत कृषी सिंचन योजना",
    },
    category: "Irrigation Subsidies",
    sectorSlug: "irrigation",
    jurisdiction: "MAHARASHTRA",
    responsibleMinistryOrDepartment:
      "Department of Agriculture, Government of Maharashtra",
    officialSchemeUrl: "https://mahadbt.maharashtra.gov.in/",
    officialGuidelineUrl: "https://gr.maharashtra.gov.in/1145/Government-Resolutions",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "mr/en",
    sourceDocumentType: "GAZETTE",
    sourceSystemRecommendation: "MAHARASHTRA_GR",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: true,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField(
        "मुख्यमंत्री शाश्वत कृषी सिंचन योजना",
        "https://mahadbt.maharashtra.gov.in/"
      ),
      shortDescription: knownField(
        "State irrigation infrastructure scheme supporting micro-irrigation, individual farm ponds, and farm pond lining on MahaDBT.",
        "https://mahadbt.maharashtra.gov.in/"
      ),
      detailedDescription: unknownField("https://gr.maharashtra.gov.in/1145/Government-Resolutions"),
      benefits: unknownField("https://mahadbt.maharashtra.gov.in/"),
      eligibilityCriteria: unknownField("https://mahadbt.maharashtra.gov.in/"),
      exclusionConditions: unknownField("https://mahadbt.maharashtra.gov.in/"),
      requiredDocuments: knownField(["7/12 extract", "8-A extract"], "https://mahadbt.maharashtra.gov.in/"),
      applicationProcedure: knownField(
        ["Apply online under Farmer Schemes on MahaDBT Portal"],
        "https://mahadbt.maharashtra.gov.in/"
      ),
      applicationDeadlines: unknownField("https://mahadbt.maharashtra.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://mahadbt.maharashtra.gov.in/"),
      department: knownField("Department of Agriculture, Government of Maharashtra", "https://mahadbt.maharashtra.gov.in/"),
      applicableGeography: knownField("Maharashtra", "https://mahadbt.maharashtra.gov.in/"),
      officialApplicationPortal: knownField("https://mahadbt.maharashtra.gov.in/", "https://mahadbt.maharashtra.gov.in/"),
      helplineDetails: unknownField("https://mahadbt.maharashtra.gov.in/"),
      sourceReferences: knownField(
        ["https://mahadbt.maharashtra.gov.in/", "https://gr.maharashtra.gov.in/1145/Government-Resolutions"],
        "https://mahadbt.maharashtra.gov.in/"
      ),
    },
  },
  {
    id: "inv-mh-magel-tyala-shettale",
    externalSchemeIdHint: "MH-MTS",
    schemeName: {
      en: "Magel Tyala Shettale (Farm Pond on Demand)",
      mr: "मागेल त्याला शेततळे योजना",
    },
    category: "Irrigation Subsidies",
    sectorSlug: "irrigation",
    jurisdiction: "MAHARASHTRA",
    responsibleMinistryOrDepartment:
      "Department of Agriculture, Government of Maharashtra",
    officialSchemeUrl: "https://mahadbt.maharashtra.gov.in/",
    officialGuidelineUrl: "https://gr.maharashtra.gov.in/1145/Government-Resolutions",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "mr/en",
    sourceDocumentType: "GAZETTE",
    sourceSystemRecommendation: "MAHARASHTRA_GR",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: true,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField("मागेल त्याला शेततळे (Magel Tyala Shettale)", "https://mahadbt.maharashtra.gov.in/"),
      shortDescription: knownField(
        "Drought-mitigation scheme providing grants/subsidies for constructing individual farm ponds on demand.",
        "https://krishi.maharashtra.gov.in/"
      ),
      detailedDescription: unknownField("https://gr.maharashtra.gov.in/1145/Government-Resolutions"),
      benefits: unknownField("https://mahadbt.maharashtra.gov.in/"),
      eligibilityCriteria: unknownField("https://mahadbt.maharashtra.gov.in/"),
      exclusionConditions: unknownField("https://mahadbt.maharashtra.gov.in/"),
      requiredDocuments: unknownField("https://mahadbt.maharashtra.gov.in/"),
      applicationProcedure: unknownField("https://mahadbt.maharashtra.gov.in/"),
      applicationDeadlines: unknownField("https://mahadbt.maharashtra.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://mahadbt.maharashtra.gov.in/"),
      department: knownField("Department of Agriculture, Government of Maharashtra", "https://krishi.maharashtra.gov.in/"),
      applicableGeography: knownField("Maharashtra", "https://krishi.maharashtra.gov.in/"),
      officialApplicationPortal: knownField("https://mahadbt.maharashtra.gov.in/", "https://mahadbt.maharashtra.gov.in/"),
      helplineDetails: unknownField("https://krishi.maharashtra.gov.in/"),
      sourceReferences: knownField(
        ["https://mahadbt.maharashtra.gov.in/", "https://krishi.maharashtra.gov.in/"],
        "https://krishi.maharashtra.gov.in/"
      ),
    },
  },
  {
    id: "inv-mh-magel-tyala-solar-pump",
    externalSchemeIdHint: "MH-MTSKP",
    schemeName: {
      en: "Magel Tyala Saur Krishi Pump Yojana",
      mr: "मागेल त्याला सौर कृषी पंप योजना",
    },
    category: "State Agriculture Schemes",
    sectorSlug: "renewable-energy",
    jurisdiction: "MAHARASHTRA",
    responsibleMinistryOrDepartment:
      "Government of Maharashtra (Agriculture / Energy Department)",
    officialSchemeUrl: "https://krishi.maharashtra.gov.in/",
    officialGuidelineUrl: "https://gr.maharashtra.gov.in/1145/Government-Resolutions",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "mr/en",
    sourceDocumentType: "GAZETTE",
    sourceSystemRecommendation: "MAHARASHTRA_GR",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: true,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField("मागेल त्याला सौर कृषी पंप योजना", "https://krishi.maharashtra.gov.in/"),
      shortDescription: knownField(
        "Provides off-grid solar agricultural water pumps to Maharashtra farmers for reliable daytime irrigation.",
        "https://krishi.maharashtra.gov.in/"
      ),
      detailedDescription: unknownField("https://gr.maharashtra.gov.in/1145/Government-Resolutions"),
      benefits: unknownField("https://krishi.maharashtra.gov.in/"),
      eligibilityCriteria: unknownField("https://krishi.maharashtra.gov.in/"),
      exclusionConditions: unknownField("https://krishi.maharashtra.gov.in/"),
      requiredDocuments: unknownField("https://krishi.maharashtra.gov.in/"),
      applicationProcedure: unknownField("https://krishi.maharashtra.gov.in/"),
      applicationDeadlines: unknownField("https://krishi.maharashtra.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://krishi.maharashtra.gov.in/"),
      department: knownField("Government of Maharashtra", "https://krishi.maharashtra.gov.in/"),
      applicableGeography: knownField("Maharashtra", "https://krishi.maharashtra.gov.in/"),
      officialApplicationPortal: knownField("https://krishi.maharashtra.gov.in/", "https://krishi.maharashtra.gov.in/"),
      helplineDetails: unknownField("https://krishi.maharashtra.gov.in/"),
      sourceReferences: knownField(
        ["https://krishi.maharashtra.gov.in/", "https://gr.maharashtra.gov.in/1145/Government-Resolutions"],
        "https://krishi.maharashtra.gov.in/"
      ),
    },
  },
  {
    id: "inv-mh-bhausaheb-phundkar",
    externalSchemeIdHint: "MH-BPFLY",
    schemeName: {
      en: "Bhausaheb Phundkar Falbaug Lagvad Yojana",
      mr: "भाऊसाहेब फुंडकर फळबाग लागवड योजना",
    },
    category: "Horticulture Assistance",
    sectorSlug: "horticulture",
    jurisdiction: "MAHARASHTRA",
    responsibleMinistryOrDepartment:
      "Directorate of Horticulture, Department of Agriculture, Government of Maharashtra",
    officialSchemeUrl: "https://mahadbt.maharashtra.gov.in/",
    officialGuidelineUrl: "https://gr.maharashtra.gov.in/1145/Government-Resolutions",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "mr/en",
    sourceDocumentType: "GAZETTE",
    sourceSystemRecommendation: "MAHARASHTRA_GR",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: true,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField("भाऊसाहेब फुंडकर फळबाग लागवड योजना", "https://mahadbt.maharashtra.gov.in/"),
      shortDescription: knownField(
        "State-sponsored fruit orchard plantation scheme providing multi-year subsidies for horticulture crops in Maharashtra.",
        "https://mahadbt.maharashtra.gov.in/"
      ),
      detailedDescription: unknownField("https://gr.maharashtra.gov.in/1145/Government-Resolutions"),
      benefits: unknownField("https://mahadbt.maharashtra.gov.in/"),
      eligibilityCriteria: unknownField("https://mahadbt.maharashtra.gov.in/"),
      exclusionConditions: unknownField("https://mahadbt.maharashtra.gov.in/"),
      requiredDocuments: unknownField("https://mahadbt.maharashtra.gov.in/"),
      applicationProcedure: knownField(
        ["Apply online via MahaDBT Farmer Portal"],
        "https://mahadbt.maharashtra.gov.in/"
      ),
      applicationDeadlines: unknownField("https://mahadbt.maharashtra.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://mahadbt.maharashtra.gov.in/"),
      department: knownField("Directorate of Horticulture, Maharashtra", "https://mahadbt.maharashtra.gov.in/"),
      applicableGeography: knownField("Maharashtra", "https://mahadbt.maharashtra.gov.in/"),
      officialApplicationPortal: knownField("https://mahadbt.maharashtra.gov.in/", "https://mahadbt.maharashtra.gov.in/"),
      helplineDetails: unknownField("https://mahadbt.maharashtra.gov.in/"),
      sourceReferences: knownField(["https://mahadbt.maharashtra.gov.in/"], "https://mahadbt.maharashtra.gov.in/"),
    },
  },
  {
    id: "inv-mh-krishi-yantrikikaran",
    externalSchemeIdHint: "MH-KY",
    schemeName: {
      en: "State Agricultural Mechanization Scheme (Krishi Yantrikikaran)",
      mr: "कृषी यांत्रिकीकरण योजना (महाराष्ट्र राज्य)",
    },
    category: "Farm Equipment Subsidies",
    sectorSlug: "mechanization",
    jurisdiction: "MAHARASHTRA",
    responsibleMinistryOrDepartment:
      "Department of Agriculture, Government of Maharashtra",
    officialSchemeUrl: "https://mahadbt.maharashtra.gov.in/",
    officialGuidelineUrl: "https://gr.maharashtra.gov.in/1145/Government-Resolutions",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "mr/en",
    sourceDocumentType: "PORTAL",
    sourceSystemRecommendation: "MAHARASHTRA_GR",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: true,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField("कृषी यांत्रिकीकरण योजना", "https://mahadbt.maharashtra.gov.in/"),
      shortDescription: knownField(
        "Provides subsidies to Maharashtra farmers via MahaDBT for tractors, power tillers, and agricultural implements.",
        "https://mahadbt.maharashtra.gov.in/"
      ),
      detailedDescription: unknownField("https://mahadbt.maharashtra.gov.in/"),
      benefits: unknownField("https://mahadbt.maharashtra.gov.in/"),
      eligibilityCriteria: unknownField("https://mahadbt.maharashtra.gov.in/"),
      exclusionConditions: unknownField("https://mahadbt.maharashtra.gov.in/"),
      requiredDocuments: unknownField("https://mahadbt.maharashtra.gov.in/"),
      applicationProcedure: knownField(
        ["Apply via MahaDBT Agricultural Mechanization module"],
        "https://mahadbt.maharashtra.gov.in/"
      ),
      applicationDeadlines: unknownField("https://mahadbt.maharashtra.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://mahadbt.maharashtra.gov.in/"),
      department: knownField("Department of Agriculture, Government of Maharashtra", "https://mahadbt.maharashtra.gov.in/"),
      applicableGeography: knownField("Maharashtra", "https://mahadbt.maharashtra.gov.in/"),
      officialApplicationPortal: knownField("https://mahadbt.maharashtra.gov.in/", "https://mahadbt.maharashtra.gov.in/"),
      helplineDetails: unknownField("https://mahadbt.maharashtra.gov.in/"),
      sourceReferences: knownField(["https://mahadbt.maharashtra.gov.in/"], "https://mahadbt.maharashtra.gov.in/"),
    },
  },
  {
    id: "inv-mh-birsa-munda",
    externalSchemeIdHint: "MH-BMKKY",
    schemeName: {
      en: "Birsa Munda Krishi Kranti Yojana",
      mr: "बिरसा मुंडा कृषी क्रांती योजना",
    },
    category: "Maharashtra Farmer Welfare",
    sectorSlug: "irrigation",
    jurisdiction: "MAHARASHTRA",
    responsibleMinistryOrDepartment:
      "Department of Agriculture (Tribal Sub Plan), Government of Maharashtra",
    officialSchemeUrl: "https://mahadbt.maharashtra.gov.in/",
    officialGuidelineUrl: "https://gr.maharashtra.gov.in/1145/Government-Resolutions",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "mr/en",
    sourceDocumentType: "GAZETTE",
    sourceSystemRecommendation: "MAHARASHTRA_GR",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: true,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField("बिरसा मुंडा कृषी क्रांती योजना", "https://mahadbt.maharashtra.gov.in/"),
      shortDescription: knownField(
        "Irrigation and farm infrastructure assistance for Scheduled Tribe (ST) farmers in Maharashtra (wells, pumps, micro-irrigation).",
        "https://mahadbt.maharashtra.gov.in/"
      ),
      detailedDescription: unknownField("https://gr.maharashtra.gov.in/1145/Government-Resolutions"),
      benefits: knownField(
        ["Assistance for new irrigation wells (up to ₹2,50,000), pump sets, pipes, and drip/sprinkler systems"],
        "https://mahadbt.maharashtra.gov.in/"
      ),
      eligibilityCriteria: knownField(
        ["Scheduled Tribe (ST) caste certificate, 7/12 and 8-A land extracts, and prescribed income ceiling"],
        "https://mahadbt.maharashtra.gov.in/"
      ),
      exclusionConditions: unknownField("https://gr.maharashtra.gov.in/1145/Government-Resolutions"),
      requiredDocuments: knownField(
        ["ST caste certificate", "7/12 extract", "8-A extract"],
        "https://mahadbt.maharashtra.gov.in/"
      ),
      applicationProcedure: knownField(
        ["Apply via MahaDBT Farmer Portal or coordinate with Taluka Agriculture Officer"],
        "https://mahadbt.maharashtra.gov.in/"
      ),
      applicationDeadlines: unknownField("https://mahadbt.maharashtra.gov.in/"),
      benefitAmountOrSubsidy: knownField("Up to ₹2,50,000 (new well component)", "https://mahadbt.maharashtra.gov.in/"),
      department: knownField("Department of Agriculture, Government of Maharashtra", "https://mahadbt.maharashtra.gov.in/"),
      applicableGeography: knownField("Maharashtra (Tribal Sub Plan & Outside TSP)", "https://mahadbt.maharashtra.gov.in/"),
      officialApplicationPortal: knownField("https://mahadbt.maharashtra.gov.in/", "https://mahadbt.maharashtra.gov.in/"),
      helplineDetails: unknownField("https://mahadbt.maharashtra.gov.in/"),
      sourceReferences: knownField(["https://mahadbt.maharashtra.gov.in/"], "https://mahadbt.maharashtra.gov.in/"),
    },
  },
  {
    id: "inv-mh-pocra",
    externalSchemeIdHint: "MH-POCRA",
    schemeName: {
      en: "Nanaji Deshmukh Krishi Sanjivani Prakalp (PoCRA / NDKSP)",
      mr: "नानाजी देशमुख कृषी संजीवनी प्रकल्प (PoCRA)",
    },
    category: "State Agriculture Schemes",
    sectorSlug: "soil-inputs",
    jurisdiction: "MAHARASHTRA",
    responsibleMinistryOrDepartment:
      "Department of Agriculture, Government of Maharashtra (PoCRA)",
    officialSchemeUrl: "https://mahapocra.gov.in/",
    officialGuidelineUrl: "https://mahapocra.gov.in/",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "mr/en",
    sourceDocumentType: "PORTAL",
    sourceSystemRecommendation: "MAHARASHTRA_GR",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: true,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField("नानाजी देशमुख कृषी संजीवनी प्रकल्प (PoCRA)", "https://mahapocra.gov.in/"),
      shortDescription: knownField(
        "Project on Climate Resilient Agriculture supporting smallholder farmers in selected climate-vulnerable districts of Maharashtra.",
        "https://mahapocra.gov.in/"
      ),
      detailedDescription: unknownField("https://mahapocra.gov.in/"),
      benefits: unknownField("https://mahapocra.gov.in/"),
      eligibilityCriteria: unknownField("https://mahapocra.gov.in/"),
      exclusionConditions: unknownField("https://mahapocra.gov.in/"),
      requiredDocuments: unknownField("https://mahapocra.gov.in/"),
      applicationProcedure: unknownField("https://mahapocra.gov.in/"),
      applicationDeadlines: unknownField("https://mahapocra.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://mahapocra.gov.in/"),
      department: knownField("Department of Agriculture, Government of Maharashtra", "https://mahapocra.gov.in/"),
      applicableGeography: knownField("Selected Climate-Vulnerable Districts in Maharashtra", "https://mahapocra.gov.in/"),
      officialApplicationPortal: knownField("https://mahapocra.gov.in/", "https://mahapocra.gov.in/"),
      helplineDetails: unknownField("https://mahapocra.gov.in/"),
      sourceReferences: knownField(["https://mahapocra.gov.in/"], "https://mahapocra.gov.in/"),
    },
  },
  {
    id: "inv-mh-panjabrao-interest",
    externalSchemeIdHint: "MH-PDVY",
    schemeName: {
      en: "Dr. Panjabrao Deshmukh Interest Rebate Scheme",
      mr: "डॉ. पंजाबराव देशमुख व्याज सवलत योजना",
    },
    category: "Farmer Financial Assistance",
    sectorSlug: "credit-finance",
    jurisdiction: "MAHARASHTRA",
    responsibleMinistryOrDepartment:
      "Co-operation, Marketing & Textiles Department, Government of Maharashtra",
    officialSchemeUrl: "https://krishi.maharashtra.gov.in/",
    officialGuidelineUrl: "https://gr.maharashtra.gov.in/1145/Government-Resolutions",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "mr/en",
    sourceDocumentType: "GAZETTE",
    sourceSystemRecommendation: "MAHARASHTRA_GR",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: true,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField("डॉ. पंजाबराव देशमुख व्याज सवलत योजना", "https://krishi.maharashtra.gov.in/"),
      shortDescription: knownField(
        "Interest rebate (up to 3% on short-term crop loans up to ₹3 lakh) for farmers repaying crop loans on time.",
        "https://krishi.maharashtra.gov.in/"
      ),
      detailedDescription: unknownField("https://gr.maharashtra.gov.in/1145/Government-Resolutions"),
      benefits: knownField(
        ["Up to 3% interest rebate on short-term crop loans up to ₹3,00,000 repaid before due date"],
        "https://krishi.maharashtra.gov.in/"
      ),
      eligibilityCriteria: unknownField("https://krishi.maharashtra.gov.in/"),
      exclusionConditions: unknownField("https://krishi.maharashtra.gov.in/"),
      requiredDocuments: unknownField("https://krishi.maharashtra.gov.in/"),
      applicationProcedure: unknownField("https://krishi.maharashtra.gov.in/"),
      applicationDeadlines: unknownField("https://krishi.maharashtra.gov.in/"),
      benefitAmountOrSubsidy: knownField("Up to 3% interest rebate", "https://krishi.maharashtra.gov.in/"),
      department: knownField(
        "Co-operation Department, Government of Maharashtra",
        "https://krishi.maharashtra.gov.in/"
      ),
      applicableGeography: knownField("Maharashtra", "https://krishi.maharashtra.gov.in/"),
      officialApplicationPortal: knownField("https://krishi.maharashtra.gov.in/", "https://krishi.maharashtra.gov.in/"),
      helplineDetails: unknownField("https://krishi.maharashtra.gov.in/"),
      sourceReferences: knownField(
        ["https://krishi.maharashtra.gov.in/", "https://gr.maharashtra.gov.in/1145/Government-Resolutions"],
        "https://krishi.maharashtra.gov.in/"
      ),
    },
  },
  {
    id: "inv-mh-ahd-livestock",
    externalSchemeIdHint: "MH-AHD",
    schemeName: {
      en: "Maharashtra State Livestock & Dairy Assistance Schemes (AHD / MahaDBT)",
      mr: "महाराष्ट्र राज्य पशुसंवर्धन व दुग्धव्यवसाय सहाय्य योजना",
    },
    category: "Livestock & Allied Assistance",
    sectorSlug: "animal-husbandry",
    jurisdiction: "MAHARASHTRA",
    responsibleMinistryOrDepartment:
      "Animal Husbandry & Dairy Development Department, Government of Maharashtra",
    officialSchemeUrl: "https://ahd.maharashtra.gov.in/",
    officialGuidelineUrl: "https://gr.maharashtra.gov.in/1145/Government-Resolutions",
    publicationDate: "UNKNOWN",
    lastUpdatedDate: "UNKNOWN",
    sourceLanguage: "mr/en",
    sourceDocumentType: "PORTAL",
    sourceSystemRecommendation: "MAHARASHTRA_GR",
    retrievalDate: RETRIEVED_DATE,
    acquisitionStatus: "SOURCE_DISCOVERED",
    verificationStatus: "UNVERIFIED",
    translationStatus: {
      mrOriginalPreserved: true,
      enStatus: "AVAILABLE_UNREVIEWED",
      hiStatus: "MISSING",
    },
    extraction: {
      schemeName: knownField(
        "महाराष्ट्र राज्य पशुसंवर्धन व दुग्धव्यवसाय सहाय्य योजना",
        "https://ahd.maharashtra.gov.in/"
      ),
      shortDescription: knownField(
        "State livestock, dairy unit, goatry, and poultry subsidy programs administered by Maharashtra Animal Husbandry Department.",
        "https://ahd.maharashtra.gov.in/"
      ),
      detailedDescription: unknownField("https://ahd.maharashtra.gov.in/"),
      benefits: unknownField("https://ahd.maharashtra.gov.in/"),
      eligibilityCriteria: unknownField("https://ahd.maharashtra.gov.in/"),
      exclusionConditions: unknownField("https://ahd.maharashtra.gov.in/"),
      requiredDocuments: unknownField("https://ahd.maharashtra.gov.in/"),
      applicationProcedure: unknownField("https://ahd.maharashtra.gov.in/"),
      applicationDeadlines: unknownField("https://ahd.maharashtra.gov.in/"),
      benefitAmountOrSubsidy: unknownField("https://ahd.maharashtra.gov.in/"),
      department: knownField(
        "Animal Husbandry & Dairy Development Department, Maharashtra",
        "https://ahd.maharashtra.gov.in/"
      ),
      applicableGeography: knownField("Maharashtra", "https://ahd.maharashtra.gov.in/"),
      officialApplicationPortal: knownField("https://ahd.maharashtra.gov.in/", "https://ahd.maharashtra.gov.in/"),
      helplineDetails: unknownField("https://ahd.maharashtra.gov.in/"),
      sourceReferences: knownField(
        ["https://ahd.maharashtra.gov.in/", "https://gr.maharashtra.gov.in/1145/Government-Resolutions"],
        "https://ahd.maharashtra.gov.in/"
      ),
    },
  },
];

export function computeInventoryMissingFields(
  entry: SourceInventoryEntry
): string[] {
  const missing: string[] = [];
  if (entry.publicationDate === "UNKNOWN") missing.push("publicationDate");
  if (entry.lastUpdatedDate === "UNKNOWN") missing.push("lastUpdatedDate");
  if (entry.officialGuidelineUrl === "UNKNOWN") missing.push("officialGuidelineUrl");
  for (const fieldKey of computeMissingExtractionFields(entry.extraction)) {
    missing.push(fieldKey);
  }
  return missing;
}

export function filterSourceInventory(filters: {
  jurisdiction?: InventoryJurisdiction | "ALL";
  category?: string;
  department?: string;
  status?: AcquisitionLifecycleStage | "ALL";
  q?: string;
}): SourceInventoryEntry[] {
  return OFFICIAL_SOURCE_INVENTORY.filter((item) => {
    if (
      filters.jurisdiction &&
      filters.jurisdiction !== "ALL" &&
      item.jurisdiction !== filters.jurisdiction
    ) {
      return false;
    }
    if (
      filters.category &&
      filters.category !== "ALL" &&
      item.category !== filters.category
    ) {
      return false;
    }
    if (
      filters.department &&
      filters.department !== "ALL" &&
      item.responsibleMinistryOrDepartment !== filters.department
    ) {
      return false;
    }
    if (
      filters.status &&
      filters.status !== "ALL" &&
      item.acquisitionStatus !== filters.status
    ) {
      return false;
    }
    if (filters.q && filters.q.trim()) {
      const q = filters.q.trim().toLowerCase();
      const hay = [
        item.schemeName.en,
        item.schemeName.hi ?? "",
        item.schemeName.mr ?? "",
        item.category,
        item.responsibleMinistryOrDepartment,
        item.externalSchemeIdHint,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function summarizeInventoryCoverage() {
  const central = OFFICIAL_SOURCE_INVENTORY.filter(
    (i) => i.jurisdiction === "CENTRAL"
  );
  const maharashtra = OFFICIAL_SOURCE_INVENTORY.filter(
    (i) => i.jurisdiction === "MAHARASHTRA"
  );
  return {
    totalDiscovered: OFFICIAL_SOURCE_INVENTORY.length,
    centralCount: central.length,
    maharashtraCount: maharashtra.length,
    centralCategoriesCovered: Array.from(new Set(central.map((c) => c.category))),
    maharashtraCategoriesCovered: Array.from(
      new Set(maharashtra.map((m) => m.category))
    ),
    departments: Array.from(
      new Set(
        OFFICIAL_SOURCE_INVENTORY.map((i) => i.responsibleMinistryOrDepartment)
      )
    ),
  };
}
