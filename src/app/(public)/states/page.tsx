"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Globe2, MapPin, Search } from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { useStatesQuery } from "@/lib/api/queries";
import { formatDateShort, getLocalizedText } from "@/lib/utils/format";
import {
  BackendUnavailableCard,
  SampleDataBadge,
} from "@/components/shared/DemoModeControls";
import {
  Card,
  EmptyState,
  Input,
  SkeletonCard,
} from "@/components/ui/primitives";

export default function StatesDirectoryPage() {
  const locale = useAppStore((s) => s.locale);
  const demoMode = useAppStore((s) => s.demoMode);
  const { data: statesData, isLoading, isError, refetch } = useStatesQuery();
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<"ALL" | "STATE" | "UT">("ALL");

  const statesCoverage = statesData ?? [];

  const filtered = statesCoverage.filter((s) => {
    if (filterType !== "ALL" && s.type !== filterType) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.name.en.toLowerCase().includes(q) ||
      s.name.hi.toLowerCase().includes(q) ||
      s.name.mr.toLowerCase().includes(q) ||
      s.code.toLowerCase().includes(q)
    );
  });

  const statusBadge = (status: string) => {
    switch (status) {
      case "CORE_VERIFIED":
      case "COMPREHENSIVELY_REVIEWED":
        return "bg-trust-verified-bg text-trust-verified-fg border-trust-verified-border";
      case "PARTIALLY_VERIFIED":
        return "bg-brand-turmeric-soft text-ink border-brand-turmeric";
      case "INVENTORY_COMPLETE":
        return "bg-surface-sand text-ink border-surface-border";
      default:
        return "bg-surface-muted text-ink-muted border-surface-border";
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-brand-teal font-bold text-sm">
          <Globe2 className="w-5 h-5" />
          <span>28 States &amp; 8 Union Territories</span>
          {demoMode && <SampleDataBadge />}
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
          States & Union Territories Scheme Directory
        </h1>
        <p className="text-ink-muted max-w-3xl">
          Every state and UT is supported in our data model from day one. We publish verified counts alongside total inventoried schemes honestly — Wave 1 deep verification starts with Maharashtra, while Central schemes apply everywhere.
        </p>
      </div>

      {/* Search & Type Filter */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-5 h-5 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by state or UT name (e.g. Maharashtra, Punjab, Ladakh)..."
            className="pl-11"
          />
        </div>
        <div className="flex items-center gap-2">
          {(["ALL", "STATE", "UT"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterType(t)}
              className={`min-h-[44px] px-4 rounded-input border text-sm font-semibold cursor-pointer ${
                filterType === t
                  ? "bg-brand-teal text-white border-brand-teal"
                  : "bg-surface-white text-ink border-surface-border"
              }`}
            >
              {t === "ALL" ? "All (36)" : t === "STATE" ? "States (28)" : "UTs (8)"}
            </button>
          ))}
        </div>
      </div>

      {/* Loading / Error / Empty / Data */}
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : isError ? (
        <BackendUnavailableCard
          message="The 28 States & 8 UTs coverage directory connects to the live registry once configured. You can preview the directory using sample data."
          onRetry={() => refetch()}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching States or UTs found"
          body="Try clearing the search query or wait for state reference data to be seeded."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((st) => (
            <Link key={st.code} href={`/states/${st.code}`} className="group">
              <Card className="p-5 h-full flex flex-col justify-between gap-3 hover:border-brand-teal transition-colors">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-surface-sand border border-surface-border">
                      {st.code} · {st.type} · Wave {st.wave}
                    </span>
                    {demoMode ? (
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-surface-sand text-ink-muted border border-surface-border">
                        Directory
                      </span>
                    ) : (
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${statusBadge(
                          st.coverageStatus
                        )}`}
                      >
                        {st.coverageStatus.replace(/_/g, " ")}
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg font-extrabold text-ink group-hover:text-brand-teal flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-brand-teal shrink-0" />
                    <span>{getLocalizedText(st.name, locale).value}</span>
                  </h2>
                  <p className="text-xs text-ink-muted line-clamp-1">
                    {getLocalizedText(st.departmentName, locale).value}
                  </p>
                </div>

                <div className="pt-3 border-t border-surface-border/70 flex items-center justify-between text-xs">
                  {demoMode ? (
                    <>
                      <span className="font-semibold text-ink">
                        {st.districts.length > 0
                          ? `${st.districts.length} districts listed`
                          : "Central & regional schemes"}
                      </span>
                      <span className="text-brand-teal font-semibold">
                        View details →
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="font-semibold text-ink">
                        {st.verifiedCount} verified / {st.inventoryCount} inventoried
                      </span>
                      <span className="text-ink-muted">
                        {st.lastFullReviewDate
                          ? `Checked ${formatDateShort(st.lastFullReviewDate, locale)}`
                          : "Pending audit"}
                      </span>
                    </>
                  )}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
