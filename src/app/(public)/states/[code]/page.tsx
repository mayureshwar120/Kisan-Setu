"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  MapPin,
  PhoneCall,
  ShieldCheck,
} from "lucide-react";
import { useSchemesQuery, useStateDetailQuery } from "@/lib/api/queries";
import { useAppStore } from "@/lib/store/useAppStore";
import { formatDateShort, getLocalizedText } from "@/lib/utils/format";
import { ExternalOfficialLink } from "@/components/trust/TrustComponents";
import { SchemeCard } from "@/components/shared/SchemeCard";
import {
  BackendUnavailableCard,
  SampleDataBadge,
} from "@/components/shared/DemoModeControls";
import {
  Card,
  EmptyState,
  SelectNative,
  SkeletonCard,
} from "@/components/ui/primitives";

export default function StateDetailPage() {
  const params = useParams<{ code: string }>();
  const code = params.code.toUpperCase();
  const {
    data: stateInfo,
    isLoading,
    isError,
    refetch,
  } = useStateDetailQuery(code);
  const [selectedDistrict, setSelectedDistrict] = useState("ALL");
  const { data: schemesData, isLoading: schemesLoading } = useSchemesQuery({
    state: code,
    district: selectedDistrict !== "ALL" ? selectedDistrict : undefined,
    verification: "VERIFIED_ONLY",
    limit: 50,
  });
  const locale = useAppStore((s) => s.locale);
  const demoMode = useAppStore((s) => s.demoMode);

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-10">
        <SkeletonCard />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <BackendUnavailableCard
          message="Unable to load state details from the backend API."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  if (!stateInfo) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <EmptyState
          title="State or UT not found"
          body="Select a valid state or union territory from the directory."
          action={
            <Link
              href="/states"
              className="min-h-[48px] px-5 py-2.5 rounded-input bg-brand-teal text-white font-semibold inline-flex items-center"
            >
              All States & UTs
            </Link>
          }
        />
      </div>
    );
  }

  const apiSchemes = schemesData?.items ?? [];
  const stateSchemes = apiSchemes.filter(
    (s) => s.level === "STATE" && s.stateCode === stateInfo.code
  );
  const centralSchemes = apiSchemes.filter((s) => s.level === "CENTRAL");

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <Link
        href="/states"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-teal hover:underline"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>All 28 States & 8 UTs</span>
      </Link>

      {/* State Header Card */}
      <Card className="p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-teal-soft text-brand-teal">
                {stateInfo.type} · Wave {stateInfo.wave}
              </span>
              {demoMode ? (
                <SampleDataBadge />
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-surface-sand border border-surface-border">
                  {stateInfo.coverageStatus.replace(/_/g, " ")}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
              {getLocalizedText(stateInfo.name, locale).value}
            </h1>
            <p className="text-sm text-ink-muted">
              {getLocalizedText(stateInfo.departmentName, locale).value}
            </p>
          </div>

          <ExternalOfficialLink
            url={stateInfo.officialPortalUrl}
            label="Official State Portal"
          />
        </div>

        {/* Honest Coverage Metrics */}
        {!demoMode && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
            <div className="p-3 rounded-input bg-surface-sand">
              <p className="text-xs font-bold text-ink-muted">Inventoried</p>
              <p className="text-xl font-extrabold text-ink">{stateInfo.inventoryCount}</p>
            </div>
            <div className="p-3 rounded-input bg-trust-verified-bg">
              <p className="text-xs font-bold text-trust-verified-fg">Verified</p>
              <p className="text-xl font-extrabold text-trust-verified-fg">
                {stateInfo.verifiedCount}
              </p>
            </div>
            <div className="p-3 rounded-input bg-brand-turmeric-soft">
              <p className="text-xs font-bold text-[#8C5A00]">Under Review</p>
              <p className="text-xl font-extrabold text-ink">{stateInfo.underReviewCount}</p>
            </div>
            <div className="p-3 rounded-input bg-brand-terracotta-soft">
              <p className="text-xs font-bold text-brand-terracotta">Stale</p>
              <p className="text-xl font-extrabold text-brand-terracotta">
                {stateInfo.staleCount}
              </p>
            </div>
            <div className="p-3 rounded-input bg-surface-sand col-span-2 sm:col-span-1">
              <p className="text-xs font-bold text-ink-muted">Last Full Review</p>
              <p className="text-sm font-bold text-ink mt-1">
                {stateInfo.lastFullReviewDate
                  ? formatDateShort(stateInfo.lastFullReviewDate, locale)
                  : "Not started"}
              </p>
            </div>
          </div>
        )}

        {/* Helpline & District Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-surface-border">
          <div className="flex items-center gap-2 text-sm">
            <PhoneCall className="w-4 h-4 text-brand-teal" />
            <span className="font-bold">State Helpline:</span>
            <a
              href={`tel:${stateInfo.helplineNumber}`}
              className="font-bold text-brand-teal hover:underline"
            >
              {stateInfo.helplineNumber}
            </a>
            <span className="text-xs text-ink-muted">
              (verified {formatDateShort(stateInfo.helplineVerifiedAt, locale)})
            </span>
          </div>

          {stateInfo.districts.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor="state-dist-select" className="text-xs font-bold text-ink-muted whitespace-nowrap">
                Filter District:
              </label>
              <SelectNative
                id="state-dist-select"
                className="min-h-[42px] text-sm"
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
              >
                <option value="ALL">All Districts</option>
                {stateInfo.districts.map((d) => (
                  <option key={d.code} value={d.code}>
                    {getLocalizedText(d.name, locale).value}
                  </option>
                ))}
              </SelectNative>
              {selectedDistrict !== "ALL" && (
                <Link
                  href={`/schemes/state/${stateInfo.code}/${selectedDistrict}`}
                  className="text-xs font-bold text-brand-teal whitespace-nowrap hover:underline"
                >
                  Open district view →
                </Link>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* State-Specific Schemes */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-xl sm:text-2xl font-extrabold text-ink">
            {demoMode
              ? `State & District Schemes in ${getLocalizedText(stateInfo.name, locale).value}`
              : `Verified State & District Schemes in ${getLocalizedText(stateInfo.name, locale).value}`}
          </h2>
          {demoMode && <SampleDataBadge />}
        </div>
        {schemesLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : stateSchemes.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {stateSchemes.map((s) => (
              <SchemeCard key={s.id} scheme={s} />
            ))}
          </div>
        ) : (
          <Card className="p-6 bg-surface-white space-y-2">
            <p className="font-bold text-ink flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-brand-teal" />
              State-specific schemes for {stateInfo.name.en} are not yet verified
            </p>
            <p className="text-sm text-ink-muted">
              Rather than showing unverified drafts, we list verified Central India schemes below that already apply to farmers in {stateInfo.name.en}.
            </p>
          </Card>
        )}
      </section>

      {/* Agriculture Department Offices */}
      {stateInfo.offices.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-extrabold text-ink flex items-center gap-2">
            <Building2 className="w-5 h-5 text-brand-teal" />
            Verified Agriculture Department Offices
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            {stateInfo.offices.map((off, idx) => (
              <Card key={idx} className="p-4 space-y-1.5">
                <p className="text-xs font-bold text-brand-teal uppercase flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {off.district}
                </p>
                <p className="font-bold text-ink text-sm">{off.officeName}</p>
                <p className="text-xs text-ink-muted">{off.address}</p>
                <p className="text-xs font-semibold text-ink pt-1">
                  Phone: {off.phone} · Verified {off.verifiedAt}
                </p>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Central Schemes Available Here */}
      <section className="space-y-4">
        <h2 className="text-xl sm:text-2xl font-extrabold text-ink">
          Central Government Schemes Available in {getLocalizedText(stateInfo.name, locale).value}
        </h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {centralSchemes.map((s) => (
            <SchemeCard key={s.id} scheme={s} />
          ))}
        </div>
      </section>
    </div>
  );
}
