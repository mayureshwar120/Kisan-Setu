import type {
  ApiErrorResponse,
  ApiHealthResponse,
  BenefitType,
  CoverageOverviewResponse,
  EligibilityEvaluateResponse,
  FarmerType,
  FarmerWizardProfile,
  LocaleCode,
  PaginationMeta,
  PaginatedSchemesResponse,
  Scheme,
  SchemeDetailResponse,
  SchemeEligibilityResult,
  SchemeLevel,
  SchemeStatus,
  SearchSuggestResponse,
  SectorSlug,
  StateUTInfo,
  StatesListResponse,
} from "@/types/domain";
import { useAppStore } from "@/lib/store/useAppStore";
import { evaluateAllEligibleSchemes } from "@/features/eligibility/rule-runner";

export interface SchemeQueryFilters {
  q?: string;
  state?: string;
  district?: string;
  level?: SchemeLevel | "ALL";
  sector?: SectorSlug | "ALL";
  category?: string;
  benefitType?: BenefitType | "ALL";
  farmerType?: FarmerType | "ALL";
  status?: SchemeStatus | "ALL";
  deadlineOnly?: boolean;
  verification?: "VERIFIED_DEFAULT" | "VERIFIED_ONLY" | "STALE_ONLY" | "INCLUDE_UNVERIFIED";
  sort?: "relevance" | "benefit" | "deadline" | "updated";
  page?: number;
  limit?: number;
  locale?: LocaleCode;
}

import { ApiClientError } from "./apiError";
export { ApiClientError };

export type ApiClientMode = "local" | "remote" | "hybrid";

export function getApiClientMode(): ApiClientMode {
  const configured = process.env.NEXT_PUBLIC_API_MODE;
  if (configured === "remote" || configured === "hybrid" || configured === "local") {
    return configured;
  }
  return "remote";
}

function getActiveLocale(explicitLocale?: LocaleCode): LocaleCode {
  if (explicitLocale) return explicitLocale;
  try {
    return useAppStore.getState().locale;
  } catch {
    return "en";
  }
}

export function buildSchemesQueryString(filters: SchemeQueryFilters = {}): string {
  const params = new URLSearchParams();

  if (filters.q && filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.state && filters.state !== "ALL") params.set("state", filters.state);
  if (filters.district && filters.district !== "ALL") {
    params.set("district", filters.district);
  }
  if (filters.level && filters.level !== "ALL") params.set("level", filters.level);
  if (filters.sector && filters.sector !== "ALL") params.set("sector", filters.sector);
  if (filters.category && filters.category !== "ALL") {
    params.set("category", filters.category);
  }
  if (filters.benefitType && filters.benefitType !== "ALL") {
    params.set("benefitType", filters.benefitType);
  }
  if (filters.farmerType && filters.farmerType !== "ALL") {
    params.set("farmerType", filters.farmerType);
  }
  if (filters.status && filters.status !== "ALL") {
    params.set("status", filters.status);
  }
  if (filters.deadlineOnly) params.set("deadlineOnly", "true");
  if (filters.sort) params.set("sort", filters.sort);
  if (filters.page !== undefined) params.set("page", String(filters.page));
  if (filters.limit !== undefined) params.set("limit", String(filters.limit));

  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

async function apiFetch<T>(
  path: string,
  options: {
    method?: "GET" | "POST";
    body?: unknown;
    locale?: LocaleCode;
    fetchImpl?: typeof fetch;
  } = {}
): Promise<T> {
  const fetchFn = options.fetchImpl ?? fetch;
  const locale = getActiveLocale(options.locale);

  const headers: Record<string, string> = {
    Accept: "application/json",
    "Accept-Language": locale,
  };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetchFn(path, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const payload = (await response.json().catch(() => null)) as
    | (T & Partial<ApiErrorResponse>)
    | null;

  if (!response.ok) {
    const errPayload = payload?.error;
    throw new ApiClientError(
      response.status,
      errPayload?.code ?? "HTTP_ERROR",
      errPayload?.message ?? `Request failed with status ${response.status}`,
      errPayload?.details
    );
  }

  return payload as T;
}

export const remoteKisanSetuClient = {
  listSchemes(
    filters: SchemeQueryFilters = {},
    fetchImpl?: typeof fetch
  ): Promise<PaginatedSchemesResponse> {
    const qs = buildSchemesQueryString(filters);
    return apiFetch<PaginatedSchemesResponse>(`/api/v1/schemes${qs}`, {
      locale: filters.locale,
      fetchImpl,
    });
  },

  getSchemeBySlug(
    slug: string,
    locale?: LocaleCode,
    fetchImpl?: typeof fetch
  ): Promise<SchemeDetailResponse> {
    return apiFetch<SchemeDetailResponse>(
      `/api/v1/schemes/${encodeURIComponent(slug)}`,
      { locale, fetchImpl }
    );
  },

  suggestSchemes(
    query: string,
    options: { state?: string; limit?: number; locale?: LocaleCode } = {},
    fetchImpl?: typeof fetch
  ): Promise<SearchSuggestResponse> {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (options.state && options.state !== "ALL") {
      params.set("state", options.state);
    }
    if (options.limit !== undefined) {
      params.set("limit", String(options.limit));
    }
    const qs = params.toString();
    return apiFetch<SearchSuggestResponse>(
      `/api/v1/search/suggest${qs ? `?${qs}` : ""}`,
      { locale: options.locale, fetchImpl }
    );
  },

  evaluateEligibility(
    profile: FarmerWizardProfile,
    options: { schemeSlugs?: string[]; locale?: LocaleCode } = {},
    fetchImpl?: typeof fetch
  ): Promise<EligibilityEvaluateResponse> {
    return apiFetch<EligibilityEvaluateResponse>("/api/v1/eligibility/evaluate", {
      method: "POST",
      body: {
        profile,
        ...(options.schemeSlugs?.length ? { schemeSlugs: options.schemeSlugs } : {}),
      },
      locale: options.locale,
      fetchImpl,
    });
  },

  listStates(
    options: {
      type?: "ALL" | "STATE" | "UT";
      q?: string;
      locale?: LocaleCode;
    } = {},
    fetchImpl?: typeof fetch
  ): Promise<StatesListResponse> {
    const params = new URLSearchParams();
    if (options.type) params.set("type", options.type);
    if (options.q?.trim()) params.set("q", options.q.trim());
    const qs = params.toString();
    return apiFetch<StatesListResponse>(`/api/v1/states${qs ? `?${qs}` : ""}`, {
      locale: options.locale,
      fetchImpl,
    });
  },

  getCoverage(
    options: { state?: string; snapshotDate?: string; locale?: LocaleCode } = {},
    fetchImpl?: typeof fetch
  ): Promise<CoverageOverviewResponse> {
    const params = new URLSearchParams();
    if (options.state && options.state !== "ALL") {
      params.set("state", options.state);
    }
    if (options.snapshotDate) params.set("snapshotDate", options.snapshotDate);
    const qs = params.toString();
    return apiFetch<CoverageOverviewResponse>(
      `/api/v1/coverage${qs ? `?${qs}` : ""}`,
      { locale: options.locale, fetchImpl }
    );
  },

  getHealth(fetchImpl?: typeof fetch): Promise<ApiHealthResponse> {
    return apiFetch<ApiHealthResponse>("/api/v1/health", { fetchImpl });
  },
};

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function listSchemesFromLocalStore(filters: SchemeQueryFilters = {}): {
  items: Scheme[];
  totalMatched: number;
  unverifiedHiddenCount: number;
  pagination?: PaginationMeta;
} {
  const { schemes } = useAppStore.getState();
  let pool = [...schemes];

  const unverifiedCount = pool.filter(
    (s) =>
      s.isDemoFixture ||
      s.trust.verificationState === "UNVERIFIED" ||
      s.trust.verificationState === "UNDER_REVIEW"
  ).length;

  // Verification filter (PRD: never show UNVERIFIED by default)
  if (filters.verification === "VERIFIED_ONLY") {
    pool = pool.filter(
      (s) => !s.isDemoFixture && s.trust.verificationState === "VERIFIED"
    );
  } else if (filters.verification === "STALE_ONLY") {
    pool = pool.filter((s) => s.trust.verificationState === "STALE");
  } else if (filters.verification === "INCLUDE_UNVERIFIED") {
    // keep all including demo fixtures
  } else {
    pool = pool.filter(
      (s) =>
        !s.isDemoFixture &&
        (s.trust.verificationState === "VERIFIED" ||
          s.trust.verificationState === "STALE")
    );
  }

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
    pool = pool.filter(
      (s) => s.level === "CENTRAL" || s.stateCode === filters.state
    );
  }

  if (filters.district && filters.district !== "ALL") {
    pool = pool.filter(
      (s) => !s.districtCodes?.length || s.districtCodes.includes(filters.district!)
    );
  }

  if (filters.level && filters.level !== "ALL") {
    pool = pool.filter((s) => s.level === filters.level);
  }

  if (filters.sector && filters.sector !== "ALL") {
    const sector = filters.sector;
    pool = pool.filter((s) => s.sectors.includes(sector));
  }

  if (filters.benefitType && filters.benefitType !== "ALL") {
    const benefitType = filters.benefitType;
    pool = pool.filter((s) => s.benefitType === benefitType);
  }

  if (filters.farmerType && filters.farmerType !== "ALL") {
    const farmerType = filters.farmerType;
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
  }

  return {
    items: pool,
    totalMatched: pool.length,
    unverifiedHiddenCount: unverifiedCount,
  };
}

function isSimulatedOffline(): boolean {
  try {
    return useAppStore.getState().simulatedOffline;
  } catch {
    return false;
  }
}

function shouldAttemptRemote(mode: ApiClientMode): boolean {
  if (mode === "local") return false;
  if (mode === "hybrid" && isSimulatedOffline()) return false;
  return true;
}

function assertNotSimulatedOffline(mode: ApiClientMode) {
  if (mode === "remote" && isSimulatedOffline()) {
    throw new ApiClientError(
      503,
      "OFFLINE_SIMULATED",
      "Simulated offline mode is active. Switch back online and retry."
    );
  }
}

export const kisansetuApi = {
  remote: remoteKisanSetuClient,

  async listSchemes(filters: SchemeQueryFilters = {}): Promise<{
    items: Scheme[];
    totalMatched: number;
    unverifiedHiddenCount: number;
    pagination?: PaginationMeta;
  }> {
    const mode = getApiClientMode();
    assertNotSimulatedOffline(mode);
    if (shouldAttemptRemote(mode)) {
      try {
        const res = await remoteKisanSetuClient.listSchemes(filters);
        return {
          items: res.items,
          totalMatched: res.totalMatched,
          unverifiedHiddenCount: res.unverifiedHiddenCount,
          pagination: res.pagination,
        };
      } catch (err) {
        if (mode === "remote") throw err;
      }
    }

    await delay(120);
    return listSchemesFromLocalStore(filters);
  },

  async getSchemeBySlug(
    slug: string,
    locale?: LocaleCode
  ): Promise<Scheme | null> {
    const mode = getApiClientMode();
    assertNotSimulatedOffline(mode);
    if (shouldAttemptRemote(mode)) {
      try {
        const res = await remoteKisanSetuClient.getSchemeBySlug(slug, locale);
        return res.scheme;
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 404 && mode === "remote") {
          return null;
        }
        if (mode === "remote") throw err;
      }
    }

    await delay(80);
    const { schemes } = useAppStore.getState();
    return schemes.find((s) => s.slug === slug) ?? null;
  },

  async suggestSchemes(
    query: string,
    options: { state?: string; limit?: number; locale?: LocaleCode } = {}
  ): Promise<SearchSuggestResponse> {
    const mode = getApiClientMode();
    assertNotSimulatedOffline(mode);
    if (shouldAttemptRemote(mode)) {
      try {
        return await remoteKisanSetuClient.suggestSchemes(query, options);
      } catch (err) {
        if (mode === "remote") throw err;
      }
    }

    const locale = getActiveLocale(options.locale);
    const local = listSchemesFromLocalStore({
      q: query,
      state: options.state,
      verification: "VERIFIED_ONLY",
    });
    const limited = local.items.slice(0, options.limit ?? 8);
    const fetchedAt = new Date().toISOString();

    return {
      suggestions: limited.map((s) => ({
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
      count: limited.length,
      trust: {
        class: "VERIFIED",
        verificationState: "VERIFIED",
        verifiedOnly: true,
        fetchedAt,
      },
      meta: { locale, verifiedOnly: true, fetchedAt },
    };
  },

  async evaluateEligibility(
    profile: FarmerWizardProfile,
    locale?: LocaleCode
  ): Promise<SchemeEligibilityResult[]> {
    const mode = getApiClientMode();
    assertNotSimulatedOffline(mode);
    if (shouldAttemptRemote(mode)) {
      try {
        const res = await remoteKisanSetuClient.evaluateEligibility(profile, {
          locale,
        });
        return res.results;
      } catch (err) {
        if (mode === "remote") throw err;
      }
    }

    await delay(100);
    const { schemes } = useAppStore.getState();
    return evaluateAllEligibleSchemes(schemes, profile);
  },

  async listStates(locale?: LocaleCode): Promise<StateUTInfo[]> {
    const mode = getApiClientMode();
    assertNotSimulatedOffline(mode);
    if (shouldAttemptRemote(mode)) {
      try {
        const res = await remoteKisanSetuClient.listStates({ locale });
        return res.items;
      } catch (err) {
        if (mode === "remote") throw err;
      }
    }

    await delay(60);
    return useAppStore.getState().statesCoverage;
  },

  async getStateByCode(
    code: string,
    locale?: LocaleCode
  ): Promise<StateUTInfo | null> {
    const statesList = await this.listStates(locale);
    return (
      statesList.find((s) => s.code.toUpperCase() === code.toUpperCase()) ?? null
    );
  },

  async getCoverage(
    options: { state?: string; snapshotDate?: string; locale?: LocaleCode } = {}
  ): Promise<CoverageOverviewResponse> {
    const mode = getApiClientMode();
    assertNotSimulatedOffline(mode);
    if (shouldAttemptRemote(mode)) {
      try {
        return await remoteKisanSetuClient.getCoverage(options);
      } catch (err) {
        if (mode === "remote") throw err;
      }
    }

    const locale = getActiveLocale(options.locale);
    const { schemes, statesCoverage } = useAppStore.getState();
    const centralSchemes = schemes.filter(
      (s) => !s.isDemoFixture && s.level === "CENTRAL"
    );

    return {
      national: {
        centralVerified: centralSchemes.filter(
          (s) => s.trust.verificationState === "VERIFIED"
        ).length,
        centralStale: centralSchemes.filter(
          (s) => s.trust.verificationState === "STALE"
        ).length,
        centralUnderReview: centralSchemes.filter(
          (s) => s.trust.verificationState === "UNDER_REVIEW"
        ).length,
        centralUnverified: centralSchemes.filter(
          (s) => s.trust.verificationState === "UNVERIFIED"
        ).length,
        centralExpired: 0,
        stateVerifiedTotal: statesCoverage.reduce(
          (acc, s) => acc + s.verifiedCount,
          0
        ),
        stateInventoryTotal: statesCoverage.reduce(
          (acc, s) => acc + s.inventoryCount,
          0
        ),
        stateUnderReviewTotal: statesCoverage.reduce(
          (acc, s) => acc + s.underReviewCount,
          0
        ),
        stateStaleTotal: statesCoverage.reduce(
          (acc, s) => acc + s.staleCount,
          0
        ),
        totalStatesAndUts: statesCoverage.length,
        statesCount: statesCoverage.filter((s) => s.type === "STATE").length,
        utsCount: statesCoverage.filter((s) => s.type === "UT").length,
      },
      states: statesCoverage
        .filter(
          (s) =>
            !options.state ||
            s.code.toUpperCase() === options.state.toUpperCase()
        )
        .map((s) => ({
          code: s.code,
          name: s.name,
          type: s.type,
          wave: s.wave,
          coverageStatus: s.coverageStatus,
          inventoryCount: s.inventoryCount,
          verifiedCount: s.verifiedCount,
          underReviewCount: s.underReviewCount,
          staleCount: s.staleCount,
          unverifiedCount: Math.max(
            0,
            s.inventoryCount - s.verifiedCount - s.underReviewCount - s.staleCount
          ),
          lastFullReviewDate: s.lastFullReviewDate,
          officialPortalUrl: s.officialPortalUrl,
        })),
      limitations: {
        wave0Note:
          "Wave 0 covers core Central agricultural schemes once verified by two reviewers.",
        wave1Pilot: "Wave 1 state verification pilot focuses on Maharashtra.",
        disclaimer:
          "Unverified, under-review, stale, and expired scheme versions are never counted as verified coverage.",
      },
      meta: {
        locale,
        verifiedOnly: true,
        fetchedAt: new Date().toISOString(),
      },
    };
  },

  async getHealth(): Promise<ApiHealthResponse> {
    return remoteKisanSetuClient.getHealth();
  },
};
