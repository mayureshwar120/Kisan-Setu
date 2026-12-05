"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Filter,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { useSchemesQuery, useStatesQuery } from "@/lib/api/queries";
import { useAppStore } from "@/lib/store/useAppStore";
import type { SchemeQueryFilters } from "@/lib/api/kisansetuApi";
import type {
  BenefitType,
  FarmerType,
  SchemeLevel,
  SchemeStatus,
  SectorSlug,
} from "@/types/domain";
import { GlobalSearchBar } from "@/components/layout/GlobalControls";
import { SchemeCard } from "@/components/shared/SchemeCard";
import {
  BackendUnavailableCard,
  SampleDataBadge,
} from "@/components/shared/DemoModeControls";
import {
  Button,
  Card,
  EmptyState,
  SelectNative,
  SkeletonCard,
} from "@/components/ui/primitives";
import { getLocalizedText } from "@/lib/utils/format";

const PAGE_SIZE = 6;

const SUGGESTED_QUERIES = [
  "kisan samman",
  "kapus anudan",
  "pmfby",
  "drip",
  "solar pump",
  "kcc",
  "dairy",
];

const SECTORS: { slug: SectorSlug | "ALL"; label: string }[] = [
  { slug: "ALL", label: "All Sectors" },
  { slug: "income-support", label: "Income Support" },
  { slug: "crop-insurance", label: "Crop Insurance" },
  { slug: "irrigation", label: "Irrigation" },
  { slug: "renewable-energy", label: "Solar & Energy" },
  { slug: "credit-finance", label: "Credit & KCC" },
  { slug: "animal-husbandry", label: "Dairy & Livestock" },
  { slug: "soil-inputs", label: "Soil & Crop Inputs" },
  { slug: "mechanization", label: "Farm Mechanization" },
  { slug: "horticulture", label: "Horticulture" },
  { slug: "organic-farming", label: "Organic Farming" },
];

export function SchemeDiscoveryView({
  initialQuery = "",
  initialSector = "ALL",
  initialState = "ALL",
  initialDistrict = "ALL",
  headingOverride,
}: {
  initialQuery?: string;
  initialSector?: SectorSlug | "ALL";
  initialState?: string;
  initialDistrict?: string;
  headingOverride?: string;
}) {
  const tSchemes = useTranslations("schemes");
  const locale = useAppStore((s) => s.locale);
  const demoMode = useAppStore((s) => s.demoMode);
  const wizardProfile = useAppStore((s) => s.wizardProfile);
  const { data: statesData } = useStatesQuery();
  const statesCoverage = statesData ?? [];

  const [filters, setFilters] = useState<SchemeQueryFilters>({
    q: initialQuery,
    sector: initialSector,
    state: initialState,
    district: initialDistrict,
    level: "ALL",
    benefitType: "ALL",
    farmerType: "ALL",
    status: "ALL",
    deadlineOnly: false,
    verification: "VERIFIED_ONLY",
    sort: "relevance",
  });
  const [page, setPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const { data, isLoading, isError, refetch } = useSchemesQuery({
    ...filters,
    page,
    limit: PAGE_SIZE,
  });

  const selectedStateInfo = statesCoverage.find((s) => s.code === filters.state);

  const resetFilters = () => {
    setFilters({
      q: "",
      sector: "ALL",
      state: "ALL",
      district: "ALL",
      level: "ALL",
      benefitType: "ALL",
      farmerType: "ALL",
      status: "ALL",
      deadlineOnly: false,
      verification: "VERIFIED_DEFAULT",
      sort: "relevance",
    });
    setPage(1);
  };

  // Recommended for profiled users
  const recommended = useMemo(() => {
    if (!data?.items || !wizardProfile.stateCode) return [];
    return data.items
      .filter(
        (s) =>
          s.trust.verificationState === "VERIFIED" &&
          s.status !== "CLOSED" &&
          (s.level === "CENTRAL" || s.stateCode === wizardProfile.stateCode)
      )
      .slice(0, 2);
  }, [data?.items, wizardProfile.stateCode]);

  const totalItems = data?.pagination?.totalItems ?? data?.totalMatched ?? data?.items.length ?? 0;
  const totalPages =
    data?.pagination?.totalPages ?? Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const paginatedItems = data?.items ?? [];

  const filterFormBody = (
    <div className="space-y-4">
      <div>
        <label htmlFor="flt-state" className="block text-xs font-bold uppercase text-ink-muted mb-1">
          State / Union Territory
        </label>
        <SelectNative
          id="flt-state"
          value={filters.state ?? "ALL"}
          onChange={(e) => {
            setFilters((f) => ({ ...f, state: e.target.value, district: "ALL" }));
            setPage(1);
          }}
        >
          <option value="ALL">All India (Central + State)</option>
          {statesCoverage.map((st) => (
            <option key={st.code} value={st.code}>
              {getLocalizedText(st.name, locale).value}
            </option>
          ))}
        </SelectNative>
      </div>

      {selectedStateInfo && selectedStateInfo.districts.length > 0 && (
        <div>
          <label htmlFor="flt-dist" className="block text-xs font-bold uppercase text-ink-muted mb-1">
            District
          </label>
          <SelectNative
            id="flt-dist"
            value={filters.district ?? "ALL"}
            onChange={(e) => {
              setFilters((f) => ({ ...f, district: e.target.value }));
              setPage(1);
            }}
          >
            <option value="ALL">All Districts in {selectedStateInfo.name.en}</option>
            {selectedStateInfo.districts.map((d) => (
              <option key={d.code} value={d.code}>
                {getLocalizedText(d.name, locale).value}
              </option>
            ))}
          </SelectNative>
        </div>
      )}

      <div>
        <label htmlFor="flt-level" className="block text-xs font-bold uppercase text-ink-muted mb-1">
          Scheme Level
        </label>
        <SelectNative
          id="flt-level"
          value={filters.level ?? "ALL"}
          onChange={(e) => {
            setFilters((f) => ({ ...f, level: e.target.value as SchemeLevel | "ALL" }));
            setPage(1);
          }}
        >
          <option value="ALL">All Levels</option>
          <option value="CENTRAL">Central Government</option>
          <option value="STATE">State Government</option>
          <option value="DISTRICT">District Specific</option>
        </SelectNative>
      </div>

      <div>
        <label htmlFor="flt-sector" className="block text-xs font-bold uppercase text-ink-muted mb-1">
          Sector
        </label>
        <SelectNative
          id="flt-sector"
          value={filters.sector ?? "ALL"}
          onChange={(e) => {
            setFilters((f) => ({ ...f, sector: e.target.value as SectorSlug | "ALL" }));
            setPage(1);
          }}
        >
          {SECTORS.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.label}
            </option>
          ))}
        </SelectNative>
      </div>

      <div>
        <label htmlFor="flt-benefit" className="block text-xs font-bold uppercase text-ink-muted mb-1">
          Benefit Type
        </label>
        <SelectNative
          id="flt-benefit"
          value={filters.benefitType ?? "ALL"}
          onChange={(e) => {
            setFilters((f) => ({ ...f, benefitType: e.target.value as BenefitType | "ALL" }));
            setPage(1);
          }}
        >
          <option value="ALL">All Benefit Types</option>
          <option value="DIRECT_CASH">Direct Cash Transfer</option>
          <option value="SUBSIDY">Equipment / Capital Subsidy</option>
          <option value="INSURANCE">Crop Insurance</option>
          <option value="CREDIT_SUBVENTION">Credit / Interest Subvention</option>
          <option value="INPUT_SUPPORT">Seed / Input Support</option>
        </SelectNative>
      </div>

      <div>
        <label htmlFor="flt-farmer" className="block text-xs font-bold uppercase text-ink-muted mb-1">
          Farmer Type
        </label>
        <SelectNative
          id="flt-farmer"
          value={filters.farmerType ?? "ALL"}
          onChange={(e) => {
            setFilters((f) => ({ ...f, farmerType: e.target.value as FarmerType | "ALL" }));
            setPage(1);
          }}
        >
          <option value="ALL">All Farmer Types</option>
          <option value="MARGINAL">Marginal (&lt; 2.5 acres)</option>
          <option value="SMALL">Small (2.5–5 acres)</option>
          <option value="MEDIUM_LARGE">Medium / Large</option>
          <option value="TENANT">Tenant / Sharecropper</option>
          <option value="WOMAN_FARMER">Woman Farmer</option>
          <option value="ALLIED_PRODUCER">Dairy / Livestock / Allied</option>
        </SelectNative>
      </div>

      <div>
        <label htmlFor="flt-status" className="block text-xs font-bold uppercase text-ink-muted mb-1">
          Application Status
        </label>
        <SelectNative
          id="flt-status"
          value={filters.status ?? "ALL"}
          onChange={(e) => {
            setFilters((f) => ({ ...f, status: e.target.value as SchemeStatus | "ALL" }));
            setPage(1);
          }}
        >
          <option value="ALL">All Statuses</option>
          <option value="OPEN">Open (Deadline active)</option>
          <option value="ONGOING">Ongoing (Year-round)</option>
          <option value="CLOSED">Closed</option>
          <option value="UPCOMING">Upcoming</option>
        </SelectNative>
      </div>

      <div>
        <label htmlFor="flt-verif" className="block text-xs font-bold uppercase text-ink-muted mb-1">
          Verification State
        </label>
        <SelectNative
          id="flt-verif"
          value={filters.verification ?? "VERIFIED_ONLY"}
          onChange={(e) => {
            setFilters((f) => ({
              ...f,
              verification: e.target.value as SchemeQueryFilters["verification"],
            }));
            setPage(1);
          }}
        >
          <option value="VERIFIED_ONLY">Published & Verified Only</option>
          <option value="VERIFIED_DEFAULT">Include Expiring / Re-check Flagged</option>
        </SelectNative>
      </div>

      <label className="flex items-center gap-2.5 min-h-[44px] cursor-pointer text-sm font-semibold">
        <input
          type="checkbox"
          checked={Boolean(filters.deadlineOnly)}
          onChange={(e) => {
            setFilters((f) => ({ ...f, deadlineOnly: e.target.checked }));
            setPage(1);
          }}
          className="w-5 h-5 accent-brand-teal"
        />
        <span>Only schemes with open deadlines</span>
      </label>

      <Button type="button" variant="outline" className="w-full" onClick={resetFilters}>
        <RotateCcw className="w-4 h-4" />
        <span>{tSchemes("clearFilters")}</span>
      </Button>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header & Search */}
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
                {headingOverride ?? tSchemes("title")}
              </h1>
              {demoMode && <SampleDataBadge />}
            </div>
            <p className="text-sm sm:text-base text-ink-muted mt-1">
              {demoMode
                ? "Browsing sample agricultural schemes for demonstration. Confirm rules and deadlines on official portals."
                : tSchemes("subtitle")}
            </p>
          </div>
          <Link
            href="/check"
            className="min-h-[48px] px-4 py-2 rounded-input bg-brand-turmeric text-ink font-bold text-sm inline-flex items-center justify-center shrink-0"
          >
            Run 2-Minute Eligibility Check
          </Link>
        </div>

        <GlobalSearchBar
          initialQuery={filters.q ?? ""}
          onSearchSubmit={(q) => {
            setFilters((f) => ({ ...f, q }));
            setPage(1);
          }}
        />

        {/* Quick Suggestions */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-ink-muted">Quick search:</span>
          {SUGGESTED_QUERIES.map((sq) => (
            <button
              key={sq}
              type="button"
              onClick={() => {
                setFilters((f) => ({ ...f, q: sq }));
                setPage(1);
              }}
              className="px-3 py-1.5 rounded-full bg-surface-white border border-surface-border hover:border-brand-teal font-semibold cursor-pointer"
            >
              {sq}
            </button>
          ))}
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {SECTORS.map((sec) => {
            const active = (filters.sector ?? "ALL") === sec.slug;
            return (
              <button
                key={sec.slug}
                type="button"
                onClick={() => {
                  setFilters((f) => ({ ...f, sector: sec.slug }));
                  setPage(1);
                }}
                className={`min-h-[42px] px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap border cursor-pointer ${
                  active
                    ? "bg-brand-teal text-white border-brand-teal"
                    : "bg-surface-white text-ink border-surface-border hover:bg-surface-muted"
                }`}
              >
                {sec.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Recommended For Me Strip */}
      {recommended.length > 0 && !filters.q && filters.sector === "ALL" && (
        <Card className="p-5 bg-brand-teal-soft/45 border-brand-teal/25 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-brand-teal" />
              <h2 className="font-bold text-lg text-ink">
                {tSchemes("recommendedForMe")}
              </h2>
            </div>
            <Link href="/check/results" className="text-xs font-bold text-brand-teal hover:underline">
              View full eligibility results →
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {recommended.map((scheme) => (
              <SchemeCard
                key={`rec-${scheme.id}`}
                scheme={scheme}
                recommendationReason={`State: ${wizardProfile.stateCode}${wizardProfile.activities?.length ? ` · Crops/Activity matched` : ""}`}
              />
            ))}
          </div>
        </Card>
      )}

      {/* Main Filter Sidebar + Results Grid */}
      <div className="grid gap-6 lg:grid-cols-[290px_1fr]">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block">
          <Card className="p-5 sticky top-24">{filterFormBody}</Card>
        </aside>

        {/* Results Column */}
        <div className="space-y-4">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-white border border-surface-border rounded-card p-3.5">
            <div className="flex items-center gap-2">
              <Dialog.Root open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
                <Dialog.Trigger asChild>
                  <Button type="button" variant="outline" size="sm" className="lg:hidden">
                    <Filter className="w-4 h-4" />
                    <span>{tSchemes("filters")}</span>
                  </Button>
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
                  <Dialog.Content className="fixed inset-y-0 left-0 z-50 w-[88vw] max-w-sm bg-surface-white p-5 overflow-y-auto shadow-elevated space-y-4">
                    <div className="flex items-center justify-between border-b border-surface-border pb-3">
                      <Dialog.Title className="font-bold text-lg">{tSchemes("filters")}</Dialog.Title>
                      <Dialog.Close asChild>
                        <button type="button" aria-label="Close filters" className="p-2 rounded-input hover:bg-surface-muted">
                          <X className="w-5 h-5" />
                        </button>
                      </Dialog.Close>
                    </div>
                    {filterFormBody}
                    <Button type="button" variant="primary" className="w-full" onClick={() => setMobileFiltersOpen(false)}>
                      Show {totalItems} Results
                    </Button>
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>

              <p className="text-sm font-semibold text-ink">
                {totalItems} scheme{totalItems === 1 ? "" : "s"} found
                {data && data.unverifiedHiddenCount > 0 && filters.verification !== "INCLUDE_UNVERIFIED" && (
                  <span className="text-xs font-normal text-ink-muted ml-1.5">
                    ({data.unverifiedHiddenCount} unverified/review drafts hidden)
                  </span>
                )}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="sort-select" className="text-xs font-semibold text-ink-muted">
                {tSchemes("sortBy")}:
              </label>
              <SelectNative
                id="sort-select"
                className="w-auto min-h-[42px] text-sm"
                value={filters.sort ?? "relevance"}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    sort: e.target.value as SchemeQueryFilters["sort"],
                  }))
                }
              >
                <option value="relevance">{tSchemes("sortRelevance")}</option>
                <option value="benefit">{tSchemes("sortBenefit")}</option>
                <option value="deadline">{tSchemes("sortDeadline")}</option>
              </SelectNative>
            </div>
          </div>

          {/* States */}
          {isLoading ? (
            <div className="grid gap-4 md:grid-cols-2">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : isError ? (
            <BackendUnavailableCard onRetry={() => refetch()} />
          ) : paginatedItems.length === 0 ? (
            <EmptyState
              title={tSchemes("emptyTitle")}
              body={tSchemes("emptyBody")}
              action={
                <Button type="button" variant="primary" onClick={resetFilters}>
                  Reset All Filters
                </Button>
              }
            />
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                {paginatedItems.map((scheme) => (
                  <SchemeCard key={scheme.id} scheme={scheme} />
                ))}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <nav
                  aria-label="Pagination"
                  className="flex items-center justify-center gap-2 pt-4"
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page === 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <span className="text-sm font-semibold px-3">
                    Page {page} of {totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page === totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </Button>
                </nav>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
