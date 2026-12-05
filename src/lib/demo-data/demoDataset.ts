import type {
  BenefitType,
  CoverageOverviewResponse,
  EligibilityOutcome,
  FarmerType,
  FarmerWizardProfile,
  LocaleCode,
  PaginationMeta,
  Scheme,
  SchemeEligibilityResult,
  SearchSuggestResponse,
  SectorSlug,
  StateUTInfo,
} from "@/types/domain";
import type { SchemeQueryFilters } from "@/lib/api/kisansetuApi";
import { BENEFIT_TYPES } from "@/lib/api/validation";
import { evaluateSchemeForProfile } from "@/features/eligibility/rule-runner";
import { INITIAL_SCHEMES } from "@/lib/mock-data/schemes";
import { ALL_STATES_AND_UTS } from "@/lib/mock-data/states";

export const SAMPLE_DATA_LABEL = "Sample Data";

const BENEFIT_TYPE_SET = new Set<string>(BENEFIT_TYPES);

/**
 * Isolated sample dataset for early frontend previews when PostgreSQL is
 * not connected. Every record is explicitly marked with `isDemoFixture: true`
 * and `isDemoSample: true` so it is never mixed with or presented as officially
 * verified live database records.
 */
export const DEMO_SCHEMES: Scheme[] = INITIAL_SCHEMES.filter(
  (s) => !s.isDemoFixture && s.trust.verificationState === "VERIFIED"
).map((scheme) => ({
  ...scheme,
  id: `demo-${scheme.id}`,
  isDemoFixture: true,
  isDemoSample: true,
  createdBy: "KisanSetu Sample Catalog",
  reviewedBy: undefined,
  trust: {
    ...scheme.trust,
    verifiedAt: undefined,
    disclaimer:
      "Sample Data — Preview record for demonstration purposes only. Confirm latest eligibility rules and benefits on the official government portal.",
  },
}));

/**
 * 28 States & 8 Union Territories geographic reference directory.
 * Live verification counts are kept at 0 in sample mode so invented
 * official verification statistics are never displayed.
 */
export const DEMO_STATES: StateUTInfo[] = ALL_STATES_AND_UTS.map((st) => ({
  ...st,
  inventoryCount: 0,
  verifiedCount: 0,
  underReviewCount: 0,
  staleCount: 0,
  lastFullReviewDate: null,
}));

export function queryDemoSchemes(
  filters: SchemeQueryFilters = {},
  locale: LocaleCode = "en"
): {
  items: Scheme[];
  totalMatched: number;
  unverifiedHiddenCount: number;
  pagination: PaginationMeta;
} {
  let pool = [...DEMO_SCHEMES];

  if (filters.q && filters.q.trim()) {
    const q = filters.q.trim().toLowerCase();
    pool = pool.filter((s) => {
      const haystack = [
        s.name.en,
        s.name.hi,
        s.name.mr,
        s.shortBenefit.en,
        s.shortBenefit.hi,
        s.shortBenefit.mr,
        s.officialCode ?? "",
        ...s.tags,
        ...s.sectors,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  if (filters.state && filters.state !== "ALL") {
    const target = filters.state.toUpperCase();
    pool = pool.filter(
      (s) => s.level === "CENTRAL" || s.stateCode?.toUpperCase() === target
    );
  }

  if (filters.district && filters.district !== "ALL") {
    const targetDist = filters.district.toUpperCase();
    pool = pool.filter(
      (s) =>
        !s.districtCodes?.length ||
        s.districtCodes.some((d) => d.toUpperCase() === targetDist)
    );
  }

  if (filters.level && filters.level !== "ALL") {
    pool = pool.filter((s) => s.level === filters.level);
  }

  if (filters.sector && filters.sector !== "ALL") {
    const sector = filters.sector as SectorSlug;
    pool = pool.filter((s) => s.sectors.includes(sector));
  }

  if (filters.category && filters.category.toUpperCase() !== "ALL") {
    const catUpper = filters.category.toUpperCase();
    if (BENEFIT_TYPE_SET.has(catUpper)) {
      pool = pool.filter((s) => s.benefitType === (catUpper as BenefitType));
    } else {
      const catSector = filters.category.toLowerCase() as SectorSlug;
      pool = pool.filter((s) => s.sectors.includes(catSector));
    }
  }

  if (filters.benefitType && filters.benefitType !== "ALL") {
    pool = pool.filter((s) => s.benefitType === filters.benefitType);
  }

  if (filters.farmerType && filters.farmerType !== "ALL") {
    const farmerType = filters.farmerType as FarmerType;
    pool = pool.filter((s) => s.targetFarmerTypes.includes(farmerType));
  }

  if (filters.status && filters.status !== "ALL") {
    pool = pool.filter((s) => s.status === filters.status);
  }

  if (filters.deadlineOnly) {
    pool = pool.filter((s) => Boolean(s.deadline) && s.status === "OPEN");
  }

  if (filters.sort === "benefit") {
    pool.sort((a, b) => b.maxBenefitInr - a.maxBenefitInr);
  } else if (filters.sort === "deadline") {
    pool.sort((a, b) => {
      if (!a.deadline && !b.deadline) return 0;
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      return a.deadline.localeCompare(b.deadline);
    });
  } else if (filters.sort === "updated") {
    pool.sort((a, b) =>
      (b.trust.verifiedAt ?? "").localeCompare(a.trust.verifiedAt ?? "")
    );
  } else if (filters.q) {
    const q = filters.q.trim().toLowerCase();
    pool.sort((a, b) => {
      const aTitle = (a.name[locale] || a.name.en).toLowerCase().includes(q)
        ? 1
        : 0;
      const bTitle = (b.name[locale] || b.name.en).toLowerCase().includes(q)
        ? 1
        : 0;
      return bTitle - aTitle || b.maxBenefitInr - a.maxBenefitInr;
    });
  }

  const limit = filters.limit ?? 12;
  const page = filters.page ?? 1;
  const totalItems = pool.length;
  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / limit);
  const offset = (page - 1) * limit;

  return {
    items: pool.slice(offset, offset + limit),
    totalMatched: totalItems,
    unverifiedHiddenCount: 0,
    pagination: {
      page,
      limit,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1 && totalPages > 0,
    },
  };
}

export function getDemoSchemeBySlug(slug: string): Scheme | null {
  return DEMO_SCHEMES.find((s) => s.slug === slug) ?? null;
}

export function suggestDemoSchemes(
  query: string,
  options: { state?: string; limit?: number; locale?: LocaleCode } = {}
): SearchSuggestResponse {
  const locale = options.locale ?? "en";
  const local = queryDemoSchemes(
    { q: query, state: options.state, limit: options.limit ?? 8 },
    locale
  );
  const fetchedAt = new Date().toISOString();

  return {
    suggestions: local.items.map((s) => ({
      schemeId: s.id,
      slug: s.slug,
      officialCode: s.officialCode,
      name: s.name,
      localizedName: s.name[locale] || s.name.en,
      shortBenefit: s.shortBenefit,
      localizedShortBenefit: s.shortBenefit[locale] || s.shortBenefit.en,
      level: s.level,
      stateCode: s.stateCode,
      sectors: s.sectors,
      benefitType: s.benefitType,
      maxBenefitInr: s.maxBenefitInr,
      trust: s.trust,
    })),
    query: query.trim(),
    count: local.items.length,
    trust: {
      class: "VERIFIED",
      verificationState: "VERIFIED",
      verifiedOnly: false,
      fetchedAt,
    },
    meta: { locale, verifiedOnly: false, fetchedAt },
  };
}

export function evaluateDemoEligibility(
  profile: FarmerWizardProfile
): SchemeEligibilityResult[] {
  const results = DEMO_SCHEMES.map((scheme) =>
    evaluateSchemeForProfile(scheme, profile)
  );
  const order: Record<EligibilityOutcome, number> = {
    LIKELY: 1,
    MAYBE: 2,
    ALMOST: 3,
    CANNOT_TELL: 4,
    NOT_ELIGIBLE: 5,
  };
  return results.sort((a, b) => order[a.outcome] - order[b.outcome]);
}

export function listDemoStates(): StateUTInfo[] {
  return DEMO_STATES;
}

export function getDemoStateByCode(code: string): StateUTInfo | null {
  return (
    DEMO_STATES.find((s) => s.code.toUpperCase() === code.toUpperCase()) ?? null
  );
}

export function getDemoCoverage(
  options: { state?: string; locale?: LocaleCode } = {}
): CoverageOverviewResponse {
  const locale = options.locale ?? "en";
  const statesList = options.state
    ? DEMO_STATES.filter(
        (s) => s.code.toUpperCase() === options.state!.toUpperCase()
      )
    : DEMO_STATES;

  return {
    national: {
      centralVerified: 0,
      centralStale: 0,
      centralUnderReview: 0,
      centralUnverified: 0,
      centralExpired: 0,
      stateVerifiedTotal: 0,
      stateInventoryTotal: 0,
      stateUnderReviewTotal: 0,
      stateStaleTotal: 0,
      totalStatesAndUts: DEMO_STATES.length,
      statesCount: DEMO_STATES.filter((s) => s.type === "STATE").length,
      utsCount: DEMO_STATES.filter((s) => s.type === "UT").length,
    },
    states: statesList.map((s) => ({
      code: s.code,
      name: s.name,
      type: s.type,
      wave: s.wave,
      coverageStatus: s.coverageStatus,
      inventoryCount: 0,
      verifiedCount: 0,
      underReviewCount: 0,
      staleCount: 0,
      unverifiedCount: 0,
      lastFullReviewDate: null,
      officialPortalUrl: s.officialPortalUrl,
    })),
    limitations: {
      wave0Note:
        "Wave 0 covers core Central agricultural schemes once verified by two reviewers.",
      wave1Pilot: "Wave 1 state verification pilot focuses on Maharashtra.",
      disclaimer:
        "Sample Data preview mode: Live verification counts appear once connected to the verification database. Unverified, under-review, stale, and expired records are never counted as verified coverage.",
    },
    meta: {
      locale,
      verifiedOnly: false,
      fetchedAt: new Date().toISOString(),
    },
  };
}
