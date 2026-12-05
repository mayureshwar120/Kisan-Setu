import type { BenefitType, SectorSlug } from "@/types/domain";

/**
 * Normalizes a scheme name for secondary duplicate detection across sources.
 */
export function normalizeSchemeName(input: string): string {
  return input
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeSlug(input: string): string {
  const slug = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 140);
  return slug || "imported-scheme";
}

export function canonicalizeUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    parsed.hash = "";
    const dropParams = ["utm_source", "utm_medium", "utm_campaign", "ref"];
    for (const p of dropParams) {
      parsed.searchParams.delete(p);
    }
    const path = parsed.pathname.replace(/\/+$/, "") || "/";
    return `${parsed.protocol}//${parsed.hostname.toLowerCase()}${path}${parsed.search}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

export function inferBenefitType(text: string): BenefitType {
  const lower = text.toLowerCase();
  if (lower.includes("insurance") || lower.includes("bima") || lower.includes("विमा")) {
    return "INSURANCE";
  }
  if (lower.includes("pension") || lower.includes("mandhan") || lower.includes("पेन्शन")) {
    return "PENSION";
  }
  if (
    lower.includes("loan") ||
    lower.includes("credit") ||
    lower.includes("interest subvention") ||
    lower.includes("kcc") ||
    lower.includes("कर्ज")
  ) {
    return "CREDIT_SUBVENTION";
  }
  if (
    lower.includes("direct cash") ||
    lower.includes("income support") ||
    lower.includes("samman nidhi") ||
    lower.includes("सन्मान निधी")
  ) {
    return "DIRECT_CASH";
  }
  if (lower.includes("seed") || lower.includes("fertilizer") || lower.includes("soil")) {
    return "INPUT_SUPPORT";
  }
  return "SUBSIDY";
}

const SECTOR_KEYWORDS: { sector: SectorSlug; keywords: string[] }[] = [
  { sector: "income-support", keywords: ["income support", "samman", "nidhi", "सन्मान"] },
  { sector: "crop-insurance", keywords: ["insurance", "bima", "fasal", "पीक विमा"] },
  { sector: "irrigation", keywords: ["irrigation", "drip", "sprinkler", "micro irrigation", "सिंचन", "ठिबक"] },
  { sector: "mechanization", keywords: ["tractor", "machinery", "mechanization", "implement", "औजारे"] },
  { sector: "credit-finance", keywords: ["credit", "loan", "kcc", "interest subvention", "कर्ज"] },
  { sector: "horticulture", keywords: ["horticulture", "fruit", "vegetable", "polyhouse", "फलोत्पादन"] },
  { sector: "soil-inputs", keywords: ["soil", "seed", "fertilizer", "urea", "मृदा", "बियाणे"] },
  { sector: "animal-husbandry", keywords: ["dairy", "livestock", "cattle", "fisheries", "poultry", "पशुसंवर्धन", "दुग्ध"] },
  { sector: "renewable-energy", keywords: ["solar", "kusum", "pump", "biogas", "सौर"] },
  { sector: "organic-farming", keywords: ["organic", "natural farming", "pkvy", "सेंद्रिय"] },
  { sector: "marketing-storage", keywords: ["mandi", "enam", "storage", "warehouse", "godown", "साठवणूक"] },
  { sector: "disaster-relief", keywords: ["relief", "compensation", "drought", "hailstorm", "नुकसान भरपाई"] },
];

export function inferSectorsFromText(
  text: string,
  tags: string[] = []
): SectorSlug[] {
  const haystack = `${text} ${tags.join(" ")}`.toLowerCase();
  const matched: SectorSlug[] = [];

  for (const entry of SECTOR_KEYWORDS) {
    if (entry.keywords.some((kw) => haystack.includes(kw))) {
      matched.push(entry.sector);
    }
  }

  return matched.length > 0 ? matched : ["income-support"];
}

const AGRI_INDICATORS = [
  "agriculture",
  "farmer",
  "farmers",
  "kisan",
  "krishi",
  "crop",
  "irrigation",
  "horticulture",
  "dairy",
  "livestock",
  "animal husbandry",
  "fisheries",
  "soil",
  "seed",
  "fertilizer",
  "agri",
  "कृषी",
  "शेतकरी",
  "पीक",
  "सिंचन",
  "किसान",
  "कृषि",
];

export function isAgricultureOrAlliedScheme(
  text: string,
  categories: string[] = [],
  tags: string[] = []
): boolean {
  const haystack = [text, ...categories, ...tags].join(" ").toLowerCase();
  return AGRI_INDICATORS.some((indicator) => haystack.includes(indicator));
}
