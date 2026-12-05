import {
  evaluateAllEligibleSchemes,
  RULESET_VERSION,
} from "@/features/eligibility/rule-runner";
import type {
  ApiHealthResponse,
  BenefitType,
  CoverageOverviewResponse,
  EligibilityEvaluateResponse,
  EligibilityOutcome,
  FarmerType,
  FarmerWizardProfile,
  LocaleCode,
  LocalizedString,
  PaginatedSchemesResponse,
  Scheme,
  SchemeDetailResponse,
  SchemeSearchSuggestion,
  SearchSuggestResponse,
  SectorSlug,
  StatesListResponse,
} from "@/types/domain";
import {
  BENEFIT_TYPES,
  type ValidatedSchemeListQuery,
} from "@/lib/api/validation";
import {
  buildPreliminaryEligibilityTrustEnvelope,
  buildSchemeTrustEnvelope,
  isSchemeVersionPubliclyVisible,
  PRELIMINARY_ELIGIBILITY_DISCLAIMER,
} from "@/services/trust/trustEnvelope";
import {
  drizzlePublicDataRepository,
  type PublicDataRepository,
} from "./publicSchemeRepository";

const BENEFIT_TYPE_SET = new Set<string>(BENEFIT_TYPES);

function getLocalizedStringValue(
  text: LocalizedString,
  locale: LocaleCode
): string {
  if (locale === "hi") return text.hi || text.en;
  if (locale === "mr") return text.mr || text.en;
  return text.en;
}

function normalizeSchemeTrust(scheme: Scheme, now: Date): Scheme {
  return {
    ...scheme,
    trust: buildSchemeTrustEnvelope({
      trustClass: scheme.trust.class,
      verificationState: scheme.trust.verificationState,
      verifiedAt: scheme.trust.verifiedAt,
      expiresAt: scheme.trust.expiresAt,
      sources: scheme.trust.sources,
      schemeVersion:
        scheme.trust.schemeVersion ??
        scheme.versions[0]?.versionNo ??
        "v1.0",
      rulesetVersion: scheme.trust.rulesetVersion,
      fetchedAt: now,
    }),
  };
}

function scoreSearchMatch(
  scheme: Scheme,
  query: string,
  locale: LocaleCode
): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;

  const localizedTitle = getLocalizedStringValue(scheme.name, locale).toLowerCase();
  const allTitles = [scheme.name.en, scheme.name.hi, scheme.name.mr].map((t) =>
    t.toLowerCase()
  );
  const officialCode = (scheme.officialCode ?? "").toLowerCase();

  if (localizedTitle === q || officialCode === q) return 100;
  if (localizedTitle.startsWith(q) || officialCode.startsWith(q)) return 85;
  if (localizedTitle.includes(q)) return 70;
  if (allTitles.some((t) => t.startsWith(q))) return 65;
  if (allTitles.some((t) => t.includes(q))) return 55;
  if (scheme.tags.some((t) => t.toLowerCase().includes(q))) return 40;
  if (scheme.sectors.some((sec) => sec.toLowerCase().includes(q))) return 30;

  const shortBenefits = [
    scheme.shortBenefit.en,
    scheme.shortBenefit.hi,
    scheme.shortBenefit.mr,
  ]
    .join(" ")
    .toLowerCase();
  if (shortBenefits.includes(q)) return 20;

  return 0;
}

export async function queryPublicSchemes(
  filters: ValidatedSchemeListQuery,
  locale: LocaleCode = "en",
  repo: PublicDataRepository = drizzlePublicDataRepository,
  now: Date = new Date()
): Promise<PaginatedSchemesResponse> {
  const { schemes: rawSchemes, unverifiedHiddenCount } =
    await repo.listVerifiedSchemes(now);

  // Strict enforcement: public endpoints ONLY return VERIFIED & non-expired versions
  let hiddenCount = unverifiedHiddenCount;
  let pool = rawSchemes.filter((s) => {
    const visible =
      !s.isDemoFixture &&
      isSchemeVersionPubliclyVisible(
        {
          verificationState: s.trust.verificationState,
          expiresAt: s.trust.expiresAt,
        },
        now
      );
    if (!visible) hiddenCount += 1;
    return visible;
  });

  if (filters.state && filters.state.toUpperCase() !== "ALL") {
    const targetState = filters.state.toUpperCase();
    pool = pool.filter(
      (s) => s.level === "CENTRAL" || s.stateCode?.toUpperCase() === targetState
    );
  }

  if (filters.district && filters.district.toUpperCase() !== "ALL") {
    const targetDistrict = filters.district.toUpperCase();
    pool = pool.filter(
      (s) =>
        !s.districtCodes?.length ||
        s.districtCodes.some((d) => d.toUpperCase() === targetDistrict)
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

  const scored = new Map<string, number>();
  if (filters.q) {
    const query = filters.q;
    pool = pool.filter((s) => {
      const score = scoreSearchMatch(s, query, locale);
      scored.set(s.id, score);
      return score > 0;
    });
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
    pool.sort((a, b) => {
      const diff = (scored.get(b.id) ?? 0) - (scored.get(a.id) ?? 0);
      return diff !== 0 ? diff : b.maxBenefitInr - a.maxBenefitInr;
    });
  }

  const limit = filters.limit ?? filters.pageSize ?? 12;
  const page = filters.page;
  const totalItems = pool.length;
  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / limit);
  const offset = (page - 1) * limit;
  const pagedItems = pool
    .slice(offset, offset + limit)
    .map((s) => normalizeSchemeTrust(s, now));

  const fetchedAt = now.toISOString();

  return {
    items: pagedItems,
    totalMatched: totalItems,
    unverifiedHiddenCount: hiddenCount,
    pagination: {
      page,
      limit,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1 && totalPages > 0,
    },
    trust: {
      class: "VERIFIED",
      verificationState: "VERIFIED",
      verifiedOnly: true,
      fetchedAt,
    },
    meta: {
      locale,
      sort: filters.sort,
      verifiedOnly: true,
      fetchedAt,
    },
  };
}

export async function getPublicSchemeBySlug(
  slug: string,
  locale: LocaleCode = "en",
  repo: PublicDataRepository = drizzlePublicDataRepository,
  now: Date = new Date()
): Promise<SchemeDetailResponse | null> {
  const raw = await repo.getVerifiedSchemeBySlug(slug, now);
  if (!raw || raw.isDemoFixture) return null;

  if (
    !isSchemeVersionPubliclyVisible(
      {
        verificationState: raw.trust.verificationState,
        expiresAt: raw.trust.expiresAt,
      },
      now
    )
  ) {
    return null;
  }

  const scheme = normalizeSchemeTrust(raw, now);
  return {
    scheme,
    trust: scheme.trust,
    meta: {
      locale,
      verifiedOnly: true,
      fetchedAt: now.toISOString(),
    },
  };
}

export async function suggestPublicSchemes(
  input: { q?: string; state?: string; limit: number },
  locale: LocaleCode = "en",
  repo: PublicDataRepository = drizzlePublicDataRepository,
  now: Date = new Date()
): Promise<SearchSuggestResponse> {
  const fetchedAt = now.toISOString();
  const query = input.q?.trim() ?? "";

  if (!query) {
    return {
      suggestions: [],
      query: "",
      count: 0,
      trust: {
        class: "VERIFIED",
        verificationState: "VERIFIED",
        verifiedOnly: true,
        fetchedAt,
      },
      meta: {
        locale,
        verifiedOnly: true,
        fetchedAt,
      },
    };
  }

  const { schemes: rawSchemes } = await repo.listVerifiedSchemes(now);
  let pool = rawSchemes.filter(
    (s) =>
      !s.isDemoFixture &&
      isSchemeVersionPubliclyVisible(
        {
          verificationState: s.trust.verificationState,
          expiresAt: s.trust.expiresAt,
        },
        now
      )
  );

  if (input.state && input.state.toUpperCase() !== "ALL") {
    const targetState = input.state.toUpperCase();
    pool = pool.filter(
      (s) => s.level === "CENTRAL" || s.stateCode?.toUpperCase() === targetState
    );
  }

  const ranked = pool
    .map((scheme) => ({
      scheme,
      score: scoreSearchMatch(scheme, query, locale),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      const diff = b.score - a.score;
      return diff !== 0
        ? diff
        : b.scheme.maxBenefitInr - a.scheme.maxBenefitInr;
    })
    .slice(0, input.limit);

  const suggestions: SchemeSearchSuggestion[] = ranked.map(({ scheme }) => {
    const normalized = normalizeSchemeTrust(scheme, now);
    return {
      schemeId: normalized.id,
      slug: normalized.slug,
      officialCode: normalized.officialCode,
      name: normalized.name,
      localizedName: getLocalizedStringValue(normalized.name, locale),
      shortBenefit: normalized.shortBenefit,
      localizedShortBenefit: getLocalizedStringValue(
        normalized.shortBenefit,
        locale
      ),
      level: normalized.level,
      stateCode: normalized.stateCode,
      sectors: normalized.sectors,
      benefitType: normalized.benefitType,
      maxBenefitInr: normalized.maxBenefitInr,
      trust: normalized.trust,
    };
  });

  return {
    suggestions,
    query,
    count: suggestions.length,
    trust: {
      class: "VERIFIED",
      verificationState: "VERIFIED",
      verifiedOnly: true,
      fetchedAt,
    },
    meta: {
      locale,
      verifiedOnly: true,
      fetchedAt,
    },
  };
}

export async function evaluatePublicEligibility(
  input: {
    profile: FarmerWizardProfile;
    schemeSlugs?: string[];
  },
  locale: LocaleCode = "en",
  repo: PublicDataRepository = drizzlePublicDataRepository,
  now: Date = new Date()
): Promise<EligibilityEvaluateResponse> {
  const { schemes: rawSchemes } = await repo.listVerifiedSchemes(now);

  // Strict public gate: ONLY VERIFIED, non-expired, non-demo schemes are evaluated
  let verifiedSchemes = rawSchemes
    .filter(
      (s) =>
        !s.isDemoFixture &&
        isSchemeVersionPubliclyVisible(
          {
            verificationState: s.trust.verificationState,
            expiresAt: s.trust.expiresAt,
          },
          now
        )
    )
    .map((s) => normalizeSchemeTrust(s, now));

  if (input.schemeSlugs?.length) {
    const slugSet = new Set(input.schemeSlugs.map((s) => s.toLowerCase()));
    verifiedSchemes = verifiedSchemes.filter((s) =>
      slugSet.has(s.slug.toLowerCase())
    );
  }

  // Reuse existing pure TypeScript eligibility engine without duplicating logic
  const evaluated = evaluateAllEligibleSchemes(verifiedSchemes, input.profile);

  const results = evaluated.map((result) => ({
    ...result,
    evaluationTrust: buildPreliminaryEligibilityTrustEnvelope(
      result.scheme.trust,
      result.rulesetVersion,
      now
    ),
  }));

  const counts: Record<EligibilityOutcome, number> = {
    LIKELY: 0,
    MAYBE: 0,
    ALMOST: 0,
    NOT_ELIGIBLE: 0,
    CANNOT_TELL: 0,
  };
  for (const r of results) {
    counts[r.outcome] += 1;
  }

  const fetchedAt = now.toISOString();

  return {
    results,
    summary: {
      totalEvaluated: results.length,
      counts,
    },
    trust: {
      class: "PRELIMINARY",
      isGovernmentConfirmed: false,
      rulesetVersion: RULESET_VERSION,
      disclaimer: PRELIMINARY_ELIGIBILITY_DISCLAIMER,
      fetchedAt,
    },
    meta: {
      locale,
      rulesetVersion: RULESET_VERSION,
      verifiedOnly: true,
      fetchedAt,
    },
  };
}

export async function listPublicStates(
  filters: {
    type?: "ALL" | "STATE" | "UT";
    wave?: number;
    coverageStatus?: string;
    q?: string;
    includeDistricts?: boolean;
  },
  locale: LocaleCode = "en",
  repo: PublicDataRepository = drizzlePublicDataRepository,
  now: Date = new Date()
): Promise<StatesListResponse> {
  let items = await repo.listStatesWithCoverage(now);

  if (filters.type && filters.type !== "ALL") {
    items = items.filter((s) => s.type === filters.type);
  }
  if (filters.wave !== undefined) {
    items = items.filter((s) => s.wave === filters.wave);
  }
  if (filters.coverageStatus && filters.coverageStatus !== "ALL") {
    items = items.filter((s) => s.coverageStatus === filters.coverageStatus);
  }
  if (filters.q) {
    const q = filters.q.toLowerCase();
    items = items.filter(
      (s) =>
        s.code.toLowerCase().includes(q) ||
        s.name.en.toLowerCase().includes(q) ||
        s.name.hi.toLowerCase().includes(q) ||
        s.name.mr.toLowerCase().includes(q)
    );
  }
  if (filters.includeDistricts === false) {
    items = items.map((s) => ({ ...s, districts: [] }));
  }

  return {
    items,
    total: items.length,
    meta: {
      locale,
      fetchedAt: now.toISOString(),
    },
  };
}

export async function getPublicCoverage(
  filters: { state?: string; snapshotDate?: string },
  locale: LocaleCode = "en",
  repo: PublicDataRepository = drizzlePublicDataRepository,
  now: Date = new Date()
): Promise<CoverageOverviewResponse> {
  const overview = await repo.getCoverageOverview(
    { snapshotDate: filters.snapshotDate },
    now
  );

  const statesList = filters.state
    ? overview.states.filter(
        (s) => s.code.toUpperCase() === filters.state!.toUpperCase()
      )
    : overview.states;

  const stateVerifiedTotal = overview.states.reduce(
    (acc, s) => acc + s.verifiedCount,
    0
  );
  const stateInventoryTotal = overview.states.reduce(
    (acc, s) => acc + s.inventoryCount,
    0
  );
  const stateUnderReviewTotal = overview.states.reduce(
    (acc, s) => acc + s.underReviewCount,
    0
  );
  const stateStaleTotal = overview.states.reduce(
    (acc, s) => acc + s.staleCount,
    0
  );

  return {
    national: {
      ...overview.national,
      stateVerifiedTotal,
      stateInventoryTotal,
      stateUnderReviewTotal,
      stateStaleTotal,
      totalStatesAndUts: overview.states.length,
      statesCount: overview.states.filter((s) => s.type === "STATE").length,
      utsCount: overview.states.filter((s) => s.type === "UT").length,
    },
    states: statesList,
    limitations: {
      wave0Note:
        "Wave 0 covers core Central agricultural schemes once verified by two reviewers.",
      wave1Pilot:
        "Wave 1 state verification pilot focuses on Maharashtra.",
      disclaimer:
        "Unverified, under-review, stale, and expired scheme versions are never counted as verified coverage.",
    },
    meta: {
      locale,
      verifiedOnly: true,
      fetchedAt: now.toISOString(),
    },
  };
}

export async function getApiHealth(
  repo: PublicDataRepository = drizzlePublicDataRepository
): Promise<ApiHealthResponse> {
  const database = await repo.checkHealth();
  return {
    status: database.connected ? "ok" : "degraded",
    service: "kisansetu-api",
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV ?? "development",
    database,
  };
}
