"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  Bookmark,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Droplets,
  HelpCircle,
  IndianRupee,
  Landmark,
  MapPin,
  PhoneCall,
  ShieldCheck,
  Sprout,
  Sun,
  Tractor,
  Umbrella,
} from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { useSchemesQuery, useStatesQuery } from "@/lib/api/queries";
import { DEMO_STATES } from "@/lib/demo-data/demoDataset";
import { GlobalSearchBar } from "@/components/layout/GlobalControls";
import { SchemeCard } from "@/components/shared/SchemeCard";
import {
  BackendUnavailableCard,
  SampleDataBadge,
} from "@/components/shared/DemoModeControls";
import { TrustLegend } from "@/components/trust/TrustComponents";
import {
  Card,
  EmptyState,
  SelectNative,
  SkeletonCard,
} from "@/components/ui/primitives";
import { getLocalizedText } from "@/lib/utils/format";

export default function HomePage() {
  const tHome = useTranslations("home");
  const locale = useAppStore((s) => s.locale);
  const demoMode = useAppStore((s) => s.demoMode);
  const selectedStateCode = useAppStore((s) => s.selectedStateCode);
  const setSelectedStateCode = useAppStore((s) => s.setSelectedStateCode);
  const savedSchemeIds = useAppStore((s) => s.savedSchemeIds);

  const {
    data: schemesData,
    isLoading: schemesLoading,
    isError: schemesError,
    refetch: refetchSchemes,
  } = useSchemesQuery({ verification: "VERIFIED_ONLY", limit: 24 });
  const { data: statesData, isLoading: statesLoading } = useStatesQuery();

  const verifiedSchemes = schemesData?.items ?? [];
  const statesCoverage = statesData && statesData.length > 0 ? statesData : DEMO_STATES;

  const featuredSchemes = verifiedSchemes
    .filter((s) => s.level === "CENTRAL" || s.stateCode === selectedStateCode)
    .slice(0, 3);

  const closingSoonSchemes = verifiedSchemes
    .filter((s) => s.status === "OPEN" && Boolean(s.deadline))
    .sort((a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? ""))
    .slice(0, 3);

  const activeState = statesCoverage.find((s) => s.code === selectedStateCode);

  const needs = [
    {
      title: "Direct Income Support",
      subtitle: "PM-KISAN & State top-ups",
      href: "/schemes/category/income-support",
      icon: IndianRupee,
    },
    {
      title: "Protect My Crops",
      subtitle: "Crop insurance & disaster relief",
      href: "/schemes/category/crop-insurance",
      icon: Umbrella,
    },
    {
      title: "Drip, Sprinkler & Solar Pump",
      subtitle: "Irrigation & renewable energy",
      href: "/schemes/category/irrigation",
      icon: Droplets,
    },
    {
      title: "Farm Loan & KCC Credit",
      subtitle: "4% effective crop & dairy credit",
      href: "/schemes/category/credit-finance",
      icon: Landmark,
    },
    {
      title: "Dairy, Goatry & Poultry",
      subtitle: "Allied & landless livestock support",
      href: "/schemes/category/animal-husbandry",
      icon: Sprout,
    },
    {
      title: "Machinery & Inputs",
      subtitle: "Tractors, seeds & cotton/soyabean relief",
      href: "/schemes/category/soil-inputs",
      icon: Tractor,
    },
  ];

  const categories = [
    { slug: "income-support", label: "Income Support" },
    { slug: "crop-insurance", label: "Crop Insurance" },
    { slug: "irrigation", label: "Irrigation" },
    { slug: "renewable-energy", label: "Solar Pumps" },
    { slug: "credit-finance", label: "KCC & Credit" },
    { slug: "animal-husbandry", label: "Dairy & Livestock" },
    { slug: "mechanization", label: "Mechanization" },
    { slug: "horticulture", label: "Horticulture" },
  ];

  const journeySteps = [
    { num: "1", title: "Discover", desc: "Search Central & State schemes in plain language." },
    { num: "2", title: "Understand", desc: "30-sec audio summaries with official citations." },
    { num: "3", title: "Check Eligibility", desc: "One-question-per-screen check with honest reasons." },
    { num: "4", title: "Prepare Documents", desc: "Visual checklist with where, time & cost." },
    { num: "5", title: "Apply Officially", desc: "Verified .gov.in links & offline CSC/KVK steps." },
    { num: "6", title: "Track Progress", desc: "Log your own dates, receipt numbers & reminders." },
    { num: "7", title: "Get Help", desc: "Verified helplines, error reporting & callbacks." },
  ];

  const totalVerifiedCount = verifiedSchemes.length;
  const totalStatesInventory = statesCoverage.reduce((acc, s) => acc + s.inventoryCount, 0);

  return (
    <div className="space-y-12 sm:space-y-16">
      {/* 1. HERO SECTION */}
      <section className="bg-brand-teal text-white pt-10 pb-12 sm:pt-14 sm:pb-16 px-4 sm:px-6 border-b-4 border-brand-turmeric">
        <div className="max-w-7xl mx-auto grid gap-8 lg:grid-cols-[1.25fr_0.75fr] items-center">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs sm:text-sm font-semibold text-brand-turmeric">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Independent Farmer Companion · Zero Fees · No Brokers</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold text-white leading-tight">
              {tHome("heroTitle")}
            </h1>

            <p className="text-base sm:text-lg text-white/90 max-w-2xl leading-relaxed">
              {tHome("heroSubtitle")}
            </p>

            {/* 2. Large Voice-Enabled Search Bar */}
            <div className="max-w-2xl text-ink">
              <GlobalSearchBar large />
              <div className="flex flex-wrap items-center gap-2 mt-2.5 text-xs text-white/85">
                <span>Try searching:</span>
                {["kisan samman", "kapus anudan", "drip", "solar pump", "kcc"].map((term) => (
                  <Link
                    key={term}
                    href={`/schemes?q=${encodeURIComponent(term)}`}
                    className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white font-semibold"
                  >
                    {term}
                  </Link>
                ))}
              </div>
            </div>

            {/* 3. Primary CTAs */}
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <Link
                href="/check"
                className="min-h-[54px] px-6 py-3 rounded-input bg-brand-turmeric text-ink font-extrabold text-base hover:bg-[#d69512] transition-colors inline-flex items-center justify-center gap-2 shadow-card"
              >
                <CheckCircle2 className="w-5 h-5" />
                <span>{tHome("ctaFindSchemes")}</span>
                <ArrowRight className="w-5 h-5" />
              </Link>
              <Link
                href="/schemes"
                className="min-h-[54px] px-6 py-3 rounded-input bg-white text-brand-teal font-bold text-base hover:bg-surface-sand transition-colors inline-flex items-center justify-center gap-2"
              >
                <Compass className="w-5 h-5" />
                <span>{tHome("ctaCheckEligibility")}</span>
              </Link>
            </div>
          </div>

          {/* Right State Selector & Saved Progress Card (No mandatory login!) */}
          <div className="space-y-4">
            <Card className="p-5 text-ink space-y-4">
              <div className="flex items-center gap-2">
                <MapPin className="w-5 h-5 text-brand-teal" />
                <h2 className="font-bold text-lg text-ink">{tHome("selectYourState")}</h2>
              </div>
              <div>
                <label htmlFor="home-state-select" className="block text-xs font-semibold text-ink-muted mb-1">
                  Showing schemes for your state + Central India
                </label>
                <SelectNative
                  id="home-state-select"
                  value={selectedStateCode}
                  onChange={(e) => setSelectedStateCode(e.target.value)}
                  disabled={statesLoading}
                >
                  {statesLoading ? (
                    <option value={selectedStateCode}>Loading states...</option>
                  ) : (
                    statesCoverage.map((st) => (
                      <option key={st.code} value={st.code}>
                        {!demoMode && st.inventoryCount > 0
                          ? `${getLocalizedText(st.name, locale).value} (${st.verifiedCount} state verified)`
                          : getLocalizedText(st.name, locale).value}
                      </option>
                    ))
                  )}
                </SelectNative>
              </div>
              {activeState && (
                <div className="p-3 rounded-input bg-surface-sand text-sm space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-ink">
                      {getLocalizedText(activeState.name, locale).value}
                    </span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-brand-teal-soft text-brand-teal">
                      {!demoMode && activeState.inventoryCount > 0
                        ? activeState.coverageStatus.replace(/_/g, " ")
                        : activeState.type === "UT"
                          ? "Union Territory"
                          : "State"}
                    </span>
                  </div>
                  <p className="text-xs text-ink-muted">
                    {!demoMode && activeState.inventoryCount > 0
                      ? `${activeState.verifiedCount} state schemes verified of ${activeState.inventoryCount} inventoried (+ Central schemes).`
                      : `Browse Central and regional agricultural scheme guidance for ${getLocalizedText(activeState.name, locale).value}.`}
                  </p>
                  <Link
                    href={`/states/${activeState.code}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-brand-teal hover:underline pt-1"
                  >
                    View {getLocalizedText(activeState.name, locale).value} offices & schemes
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )}
            </Card>

            {savedSchemeIds.length > 0 && (
              <Card className="p-4 bg-brand-turmeric-soft border-brand-turmeric text-ink flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Bookmark className="w-5 h-5 text-brand-teal shrink-0" />
                  <div>
                    <p className="font-bold text-sm">
                      {savedSchemeIds.length} saved scheme{savedSchemeIds.length > 1 ? "s" : ""} on this device
                    </p>
                    <p className="text-xs text-ink-muted">Resume document checklist or tracking anytime</p>
                  </div>
                </div>
                <Link
                  href="/checklist"
                  className="min-h-[44px] px-3.5 rounded-input bg-brand-teal text-white text-xs font-bold inline-flex items-center shrink-0"
                >
                  Checklist
                </Link>
              </Card>
            )}
          </div>
        </div>
      </section>

      {/* 4. BROWSE BY NEED */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-ink">
            {tHome("browseByNeed")}
          </h2>
          <Link href="/schemes" className="text-sm font-bold text-brand-teal hover:underline inline-flex items-center gap-1">
            {tHome("viewAllSchemes")} <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {needs.map((need) => {
            const Icon = need.icon;
            return (
              <Link
                key={need.href}
                href={need.href}
                className="group bg-surface-white border border-surface-border rounded-card p-5 shadow-card hover:border-brand-teal hover:shadow-elevated transition-all flex items-start gap-4"
              >
                <div className="w-12 h-12 rounded-card bg-brand-teal-soft text-brand-teal flex items-center justify-center shrink-0 group-hover:bg-brand-teal group-hover:text-white transition-colors">
                  <Icon className="w-6 h-6" />
                </div>
                <div className="flex-1">
                  <h3 className="font-bold text-lg text-ink group-hover:text-brand-teal">
                    {need.title}
                  </h3>
                  <p className="text-sm text-ink-muted mt-0.5">{need.subtitle}</p>
                </div>
                <ArrowRight className="w-5 h-5 text-ink-subtle group-hover:text-brand-teal shrink-0 mt-1" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* 5. POPULAR CATEGORIES */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-4">
        <h2 className="text-xl sm:text-2xl font-extrabold text-ink">
          {tHome("popularCategories")}
        </h2>
        <div className="flex flex-wrap gap-2.5">
          {categories.map((cat) => (
            <Link
              key={cat.slug}
              href={`/schemes/category/${cat.slug}`}
              className="min-h-[48px] px-4 py-2 rounded-full bg-surface-white border border-surface-border text-sm font-semibold text-ink hover:border-brand-teal hover:bg-brand-teal-soft/50 inline-flex items-center"
            >
              {cat.label}
            </Link>
          ))}
        </div>
      </section>

      {/* 6. FEATURED VERIFIED SCHEMES */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-ink">
                {tHome("featuredSchemes")}
              </h2>
              {demoMode && <SampleDataBadge />}
            </div>
            <p className="text-sm text-ink-muted mt-1">
              {demoMode
                ? `Sample Central & ${activeState ? getLocalizedText(activeState.name, locale).value : "State"} agricultural schemes for preview. Confirm rules on official portals.`
                : `Checked by stewards against official circulars for ${activeState ? getLocalizedText(activeState.name, locale).value : "India"} & Central programs.`}
            </p>
          </div>
          <Link href="/schemes" className="text-sm font-bold text-brand-teal hover:underline inline-flex items-center gap-1">
            {tHome("viewAllSchemes")} <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {schemesLoading ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : schemesError ? (
          <BackendUnavailableCard
            message="Official verified schemes will appear here once connected to the verification database. You can preview the complete discovery and eligibility experience using sample data."
            onRetry={() => refetchSchemes()}
          />
        ) : featuredSchemes.length === 0 ? (
          <EmptyState
            title="No verified schemes published yet"
            body="Once stewards verify and publish official Central or State schemes into the database, they will appear here automatically."
          />
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {featuredSchemes.map((scheme) => (
              <SchemeCard key={scheme.id} scheme={scheme} />
            ))}
          </div>
        )}
      </section>

      {/* 7. CLOSING SOON */}
      {closingSoonSchemes.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <CalendarClock className="w-6 h-6 text-brand-terracotta" />
            <h2 className="text-2xl font-extrabold text-ink">{tHome("closingSoon")}</h2>
          </div>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {closingSoonSchemes.map((scheme) => (
              <SchemeCard key={scheme.id} scheme={scheme} />
            ))}
          </div>
        </section>
      )}

      {/* 8. HOW KISANSETU WORKS */}
      <section className="bg-surface-white border-y border-surface-border py-12 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-ink">
              {tHome("howItWorks")}
            </h2>
            <p className="text-ink-muted mt-1.5">
              One guided journey from discovering a scheme to tracking your official submission.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
            {journeySteps.map((st) => (
              <div
                key={st.num}
                className="p-4 rounded-card bg-surface-sand border border-surface-border/80 space-y-1.5"
              >
                <span className="w-8 h-8 rounded-full bg-brand-teal text-white font-bold text-sm inline-flex items-center justify-center">
                  {st.num}
                </span>
                <h3 className="font-bold text-base text-ink">{st.title}</h3>
                <p className="text-xs text-ink-muted leading-relaxed">{st.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. TRUST & COVERAGE */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-ink">
            {tHome("trustSectionTitle")}
          </h2>
          <Link href="/trust" className="text-sm font-bold text-brand-teal hover:underline inline-flex items-center gap-1">
            Read our verification rules <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <TrustLegend compact />

        {/* Coverage Banner */}
        <Card className="p-6 bg-brand-teal-soft/50 border-brand-teal/25 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <h3 className="text-xl font-extrabold text-ink">
              {tHome("coverageSummaryTitle")}
            </h3>
            <p className="text-sm text-ink-muted max-w-2xl">
              {!demoMode && (totalVerifiedCount > 0 || totalStatesInventory > 0) ? (
                <>
                  Data schema supports all <strong>28 States &amp; 8 Union Territories</strong>. Currently{" "}
                  <strong>{totalVerifiedCount} core Central &amp; Maharashtra pilot schemes</strong> are verified out of{" "}
                  {totalStatesInventory}+ inventoried state records. We never inflate coverage with unverified drafts.
                </>
              ) : (
                <>
                  Our registry models all <strong>28 States &amp; 8 Union Territories</strong>. Verified coverage counts update automatically as records complete two-person steward verification against official circulars.
                </>
              )}
            </p>
          </div>
          <Link
            href="/coverage"
            className="min-h-[48px] px-5 py-2.5 rounded-input bg-brand-teal text-white font-semibold hover:bg-brand-teal-dark inline-flex items-center gap-2 shrink-0"
          >
            <Sun className="w-4 h-4" />
            <span>View Coverage Dashboard</span>
          </Link>
        </Card>
      </section>

      {/* 10. HELP & HELPLINE SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <Card className="p-6 sm:p-8 bg-surface-white flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-brand-terracotta font-bold text-sm">
              <HelpCircle className="w-5 h-5" />
              <span>{tHome("helpSectionTitle")}</span>
            </div>
            <h2 className="text-2xl font-extrabold text-ink">
              Unsure about a document or spotted a fake website?
            </h2>
            <p className="text-ink-muted text-sm sm:text-base">
              Call the toll-free National Kisan Call Centre (1800-180-1551), report an error on any scheme page, or request a free callback from a vetted partner.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <a
              href="tel:18001801551"
              className="min-h-[48px] px-5 py-2.5 rounded-input bg-brand-turmeric text-ink font-bold inline-flex items-center justify-center gap-2"
            >
              <PhoneCall className="w-5 h-5" />
              <span>1800-180-1551</span>
            </a>
            <Link
              href="/help"
              className="min-h-[48px] px-5 py-2.5 rounded-input border border-surface-border bg-surface-sand font-semibold inline-flex items-center justify-center gap-2"
            >
              <ClipboardCheck className="w-5 h-5 text-brand-teal" />
              <span>Open Help Center</span>
            </Link>
          </div>
        </Card>
      </section>
    </div>
  );
}
