"use client";

import React from "react";
import Link from "next/link";
import { Globe2, ShieldCheck, AlertTriangle } from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { useCoverageQuery } from "@/lib/api/queries";
import { formatDateShort, getLocalizedText } from "@/lib/utils/format";
import {
  BackendUnavailableCard,
  SampleDataBadge,
} from "@/components/shared/DemoModeControls";
import { Card, SkeletonCard } from "@/components/ui/primitives";

export default function CoveragePage() {
  const locale = useAppStore((s) => s.locale);
  const demoMode = useAppStore((s) => s.demoMode);
  const { data, isLoading, isError, refetch } = useCoverageQuery();

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <BackendUnavailableCard
          message="Could not fetch verification coverage metrics from the backend API."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const { national, states } = data;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="space-y-2 max-w-3xl">
        <div className="flex flex-wrap items-center gap-2 text-brand-teal font-bold text-sm">
          <Globe2 className="w-5 h-5" />
          <span>Honest Coverage Dashboard</span>
          {demoMode && <SampleDataBadge />}
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
          National & State-Wise Verification Coverage
        </h1>
        <p className="text-ink-muted">
          {data.limitations.disclaimer}
        </p>
      </div>

      {/* National Totals */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs font-bold uppercase text-ink-muted">Central Schemes Verified</p>
          <p className="text-3xl font-extrabold text-brand-teal mt-1">
            {demoMode ? "—" : national.centralVerified}
          </p>
          <p className="text-xs text-ink-muted mt-1">
            {demoMode
              ? "Updates when connected to live verification DB"
              : `+${national.centralStale} Central marked Stale · +${national.centralUnderReview} Under Review`}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-bold uppercase text-ink-muted">State Schemes Verified</p>
          <p className="text-3xl font-extrabold text-brand-teal mt-1">
            {demoMode ? "—" : national.stateVerifiedTotal}
          </p>
          <p className="text-xs text-ink-muted mt-1">
            {demoMode
              ? "Awaiting live steward verification sync"
              : `Out of ${national.stateInventoryTotal} inventoried nationally`}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-bold uppercase text-ink-muted">Under Steward Review</p>
          <p className="text-3xl font-extrabold text-[#8C5A00] mt-1">
            {demoMode ? "—" : national.stateUnderReviewTotal}
          </p>
          <p className="text-xs text-ink-muted mt-1">Excluded from eligibility until approved</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-bold uppercase text-ink-muted">Pilot Focus (Wave 1)</p>
          <p className="text-xl font-extrabold text-ink mt-1">Maharashtra</p>
          <p className="text-xs text-ink-muted mt-1">
            {national.statesCount} States & {national.utsCount} UTs modeled
          </p>
        </Card>
      </div>

      {/* Limitations Notice */}
      <Card className="p-5 bg-brand-turmeric-soft/40 border-brand-turmeric flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#8C5A00] shrink-0 mt-0.5" />
        <div className="text-sm">
          <p className="font-bold text-ink">Coverage Limitations</p>
          <p className="text-ink-muted mt-0.5">
            {data.limitations.wave0Note} {data.limitations.wave1Pilot}
          </p>
        </div>
      </Card>

      {/* Full States & UTs Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-surface-sand border-b border-surface-border text-xs uppercase text-ink-muted">
                <th className="py-3.5 px-4 font-bold">State / UT</th>
                <th className="py-3.5 px-4 font-bold">Wave</th>
                <th className="py-3.5 px-4 font-bold">Coverage Status</th>
                <th className="py-3.5 px-4 font-bold">Verified / Inventory</th>
                <th className="py-3.5 px-4 font-bold">Under Review</th>
                <th className="py-3.5 px-4 font-bold">Stale</th>
                <th className="py-3.5 px-4 font-bold">Last Full Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border/70">
              {states.map((st) => (
                <tr key={st.code} className="hover:bg-surface-sand/40">
                  <td className="py-3 px-4 font-bold">
                    <Link href={`/states/${st.code}`} className="text-brand-teal hover:underline">
                      {getLocalizedText(st.name, locale).value}
                    </Link>
                    <span className="ml-2 text-[11px] font-normal text-ink-muted">
                      ({st.type})
                    </span>
                  </td>
                  <td className="py-3 px-4">Wave {st.wave}</td>
                  <td className="py-3 px-4">
                    {demoMode ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-surface-sand text-ink-muted border border-surface-border">
                        Directory Ready
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-surface-sand border border-surface-border">
                        {st.coverageStatus === "CORE_VERIFIED" && (
                          <ShieldCheck className="w-3.5 h-3.5 text-brand-teal" />
                        )}
                        {st.coverageStatus.replace(/_/g, " ")}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-semibold text-ink-muted">
                    {demoMode ? "—" : `${st.verifiedCount} / ${st.inventoryCount}`}
                  </td>
                  <td className="py-3 px-4 text-ink-muted">
                    {demoMode ? "—" : st.underReviewCount}
                  </td>
                  <td className="py-3 px-4 text-ink-muted">
                    {demoMode ? "—" : st.staleCount}
                  </td>
                  <td className="py-3 px-4 text-xs text-ink-muted">
                    {demoMode
                      ? "Awaiting live sync"
                      : st.lastFullReviewDate
                        ? formatDateShort(st.lastFullReviewDate, locale)
                        : "Pending review"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
