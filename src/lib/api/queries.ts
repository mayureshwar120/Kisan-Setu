"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ApiClientError,
  kisansetuApi,
  type SchemeQueryFilters,
} from "./kisansetuApi";
import {
  evaluateDemoEligibility,
  getDemoCoverage,
  getDemoSchemeBySlug,
  getDemoStateByCode,
  listDemoStates,
  queryDemoSchemes,
  suggestDemoSchemes,
} from "@/lib/demo-data/demoDataset";
import type { FarmerWizardProfile } from "@/types/domain";
import { useAppStore } from "@/lib/store/useAppStore";

function shouldRetryApiQuery(failureCount: number, error: unknown): boolean {
  if (
    error instanceof ApiClientError &&
    (error.status === 503 || (error.status >= 400 && error.status < 500))
  ) {
    return false;
  }
  return failureCount < 1;
}

export function useSchemesQuery(filters: SchemeQueryFilters) {
  const locale = useAppStore((s) => s.locale);
  const simulatedOffline = useAppStore((s) => s.simulatedOffline);
  const demoMode = useAppStore((s) => s.demoMode);
  return useQuery({
    queryKey: ["schemes", filters, locale, simulatedOffline, demoMode],
    queryFn: () =>
      demoMode
        ? Promise.resolve(queryDemoSchemes(filters, locale))
        : kisansetuApi.listSchemes({ ...filters, locale }),
    retry: shouldRetryApiQuery,
  });
}

export function useSchemeDetailQuery(slug: string) {
  const locale = useAppStore((s) => s.locale);
  const simulatedOffline = useAppStore((s) => s.simulatedOffline);
  const demoMode = useAppStore((s) => s.demoMode);
  return useQuery({
    queryKey: ["scheme", slug, locale, simulatedOffline, demoMode],
    queryFn: () =>
      demoMode
        ? Promise.resolve(getDemoSchemeBySlug(slug))
        : kisansetuApi.getSchemeBySlug(slug, locale),
    retry: shouldRetryApiQuery,
  });
}

export function useSchemeSuggestionsQuery(
  query: string,
  options: { state?: string; limit?: number } = {}
) {
  const locale = useAppStore((s) => s.locale);
  const demoMode = useAppStore((s) => s.demoMode);
  const trimmed = query.trim();
  return useQuery({
    queryKey: [
      "scheme-suggest",
      trimmed,
      options.state,
      options.limit,
      locale,
      demoMode,
    ],
    queryFn: () =>
      demoMode
        ? Promise.resolve(suggestDemoSchemes(trimmed, { ...options, locale }))
        : kisansetuApi.suggestSchemes(trimmed, { ...options, locale }),
    enabled: trimmed.length > 0,
    retry: shouldRetryApiQuery,
  });
}

export function useEligibilityQuery(profile: FarmerWizardProfile) {
  const locale = useAppStore((s) => s.locale);
  const simulatedOffline = useAppStore((s) => s.simulatedOffline);
  const demoMode = useAppStore((s) => s.demoMode);
  return useQuery({
    queryKey: ["eligibility", profile, locale, simulatedOffline, demoMode],
    queryFn: () =>
      demoMode
        ? Promise.resolve(evaluateDemoEligibility(profile))
        : kisansetuApi.evaluateEligibility(profile, locale),
    retry: shouldRetryApiQuery,
  });
}

export function useStatesQuery() {
  const locale = useAppStore((s) => s.locale);
  const simulatedOffline = useAppStore((s) => s.simulatedOffline);
  const demoMode = useAppStore((s) => s.demoMode);
  return useQuery({
    queryKey: ["states", locale, simulatedOffline, demoMode],
    queryFn: () =>
      demoMode
        ? Promise.resolve(listDemoStates())
        : kisansetuApi.listStates(locale),
    retry: shouldRetryApiQuery,
  });
}

export function useStateDetailQuery(code: string) {
  const locale = useAppStore((s) => s.locale);
  const simulatedOffline = useAppStore((s) => s.simulatedOffline);
  const demoMode = useAppStore((s) => s.demoMode);
  return useQuery({
    queryKey: ["state", code, locale, simulatedOffline, demoMode],
    queryFn: () =>
      demoMode
        ? Promise.resolve(getDemoStateByCode(code))
        : kisansetuApi.getStateByCode(code, locale),
    retry: shouldRetryApiQuery,
  });
}

export function useCoverageQuery(options: { state?: string } = {}) {
  const locale = useAppStore((s) => s.locale);
  const simulatedOffline = useAppStore((s) => s.simulatedOffline);
  const demoMode = useAppStore((s) => s.demoMode);
  return useQuery({
    queryKey: ["coverage", options.state, locale, simulatedOffline, demoMode],
    queryFn: () =>
      demoMode
        ? Promise.resolve(getDemoCoverage({ ...options, locale }))
        : kisansetuApi.getCoverage({ ...options, locale }),
    retry: shouldRetryApiQuery,
  });
}

export function useApiHealthQuery() {
  return useQuery({
    queryKey: ["api-health"],
    queryFn: () => kisansetuApi.getHealth(),
    retry: shouldRetryApiQuery,
  });
}
