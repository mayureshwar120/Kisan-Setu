"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as Tabs from "@radix-ui/react-tabs";
import * as Accordion from "@radix-ui/react-accordion";
import {
  ArrowLeft,
  Bookmark,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Gauge,
  HelpCircle,
  History,
  MinusCircle,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useSchemeDetailQuery } from "@/lib/api/queries";
import { useAppStore } from "@/lib/store/useAppStore";
import { evaluateSchemeForProfile } from "@/features/eligibility/rule-runner";
import { formatDateShort, getLocalizedText } from "@/lib/utils/format";
import { AudioReaderButton } from "@/components/layout/GlobalControls";
import {
  ExternalOfficialLink,
  PreliminaryNotice,
  SourceDrawer,
  TrustBadge,
  VerificationBanner,
} from "@/components/trust/TrustComponents";
import { BenefitEstimatorWidget } from "@/components/shared/BenefitEstimatorWidget";
import { DocumentChecklistWidget } from "@/components/shared/DocumentChecklistWidget";
import { ApplyGuideWidget } from "@/components/shared/ApplyGuideWidget";
import { ReportErrorModal } from "@/components/shared/ReportErrorModal";
import {
  BackendUnavailableCard,
  SampleDataBadge,
} from "@/components/shared/DemoModeControls";
import {
  Button,
  Card,
  EmptyState,
  SkeletonCard,
} from "@/components/ui/primitives";

export default function SchemeDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const {
    data: scheme,
    isLoading,
    isError,
    refetch,
  } = useSchemeDetailQuery(slug);

  const locale = useAppStore((s) => s.locale);
  const demoMode = useAppStore((s) => s.demoMode);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const wizardProfile = useAppStore((s) => s.wizardProfile);
  const savedSchemeIds = useAppStore((s) => s.savedSchemeIds);
  const toggleSaveScheme = useAppStore((s) => s.toggleSaveScheme);
  const recordRecentlyViewed = useAppStore((s) => s.recordRecentlyViewed);
  const openAuthPrompt = useAppStore((s) => s.openAuthPrompt);
  const pushToast = useAppStore((s) => s.pushToast);

  const tDetail = useTranslations("detail");

  React.useEffect(() => {
    if (isAuthenticated && scheme) {
      recordRecentlyViewed({
        schemeId: scheme.id,
        schemeSlug: scheme.slug,
        schemeName: {
          en: scheme.name.en,
          hi: scheme.name.hi,
          mr: scheme.name.mr,
        },
      });
    }
  }, [isAuthenticated, scheme, recordRecentlyViewed]);

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <BackendUnavailableCard
          message="Unable to load scheme details from the backend API right now."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  if (!scheme) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <EmptyState
          title="Scheme not found"
          body="This scheme could not be found in our registry. Browse all verified schemes instead."
          action={
            <Link
              href="/schemes"
              className="min-h-[48px] px-5 py-2.5 rounded-input bg-brand-teal text-white font-semibold inline-flex items-center"
            >
              Browse All Schemes
            </Link>
          }
        />
      </div>
    );
  }

  const isSaved = savedSchemeIds.includes(scheme.id);
  const nameLoc = getLocalizedText(scheme.name, locale);
  const summaryLoc = getLocalizedText(scheme.summary30Sec, locale);
  const deptLoc = getLocalizedText(scheme.department, locale);
  const quickEval =
    ((demoMode && scheme.isDemoSample) || !scheme.isDemoFixture) &&
    (scheme.trust.verificationState === "VERIFIED" ||
      scheme.trust.verificationState === "STALE")
      ? evaluateSchemeForProfile(scheme, wizardProfile)
      : null;

  const tabs = [
    { id: "overview", label: tDetail("tabOverview") },
    { id: "eligibility", label: tDetail("tabEligibility") },
    { id: "benefits", label: tDetail("tabBenefits") },
    { id: "documents", label: tDetail("tabDocuments") },
    { id: "apply", label: tDetail("tabApply") },
    { id: "faqs", label: tDetail("tabFaqs") },
    { id: "sources", label: tDetail("tabSources") },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/schemes"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-teal hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Explore Schemes</span>
        </Link>
        <ReportErrorModal
          schemeId={scheme.id}
          schemeSlug={scheme.slug}
          schemeName={scheme.name.en}
          triggerLabel={tDetail("reportError")}
        />
      </div>

      {/* Verification / Stale / Closed Banners */}
      <VerificationBanner
        verificationState={scheme.trust.verificationState}
        verifiedAt={scheme.trust.verifiedAt}
        isDemoFixture={scheme.isDemoFixture}
        isDemoSample={scheme.isDemoSample}
        isClosed={scheme.status === "CLOSED"}
        nextCycleHint={
          scheme.nextCycleHint
            ? getLocalizedText(scheme.nextCycleHint, locale).value
            : undefined
        }
      />

      {/* TOP HERO CARD */}
      <Card className="p-5 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-surface-sand border border-surface-border">
            {scheme.level === "CENTRAL" ? "Central Scheme" : `State Scheme · ${scheme.stateCode}`}
          </span>
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-brand-teal-soft text-brand-teal">
            Status: {scheme.status}
          </span>
          {scheme.isDemoSample ? (
            <SampleDataBadge />
          ) : (
            scheme.trust.verificationState === "VERIFIED" && (
              <TrustBadge
                trustClass="VERIFIED"
                sourceName={scheme.trust.sources[0]?.publisher}
                date={scheme.trust.verifiedAt}
              />
            )
          )}
          {scheme.deadline && scheme.status === "OPEN" && (
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-brand-terracotta-soft text-brand-terracotta">
              <CalendarClock className="w-3.5 h-3.5" />
              Deadline: {formatDateShort(scheme.deadline, locale)}
            </span>
          )}
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink leading-tight">
            {nameLoc.value}
          </h1>
          <p className="text-sm font-semibold text-ink-muted">
            Official Source: {deptLoc.value}
          </p>
        </div>

        {/* 30-Second Summary + Audio Readout */}
        <div className="p-4 rounded-card bg-surface-sand border border-surface-border space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-teal">
              30-Second Plain Summary
            </span>
            <AudioReaderButton
              text={`${nameLoc.value}. ${summaryLoc.value}`}
              label={tDetail("listenSummary")}
            />
          </div>
          <p className="text-base text-ink leading-relaxed">{summaryLoc.value}</p>
        </div>

        {/* Primary Actions */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            href="/check"
            className="min-h-[48px] px-5 py-2.5 rounded-input bg-brand-turmeric text-ink font-bold hover:bg-[#d69512] inline-flex items-center gap-2"
          >
            <Gauge className="w-5 h-5" />
            <span>{tDetail("checkIfQualify")}</span>
          </Link>

          <Button
            type="button"
            variant={isSaved ? "secondary" : "outline"}
            onClick={() => {
              if (!isAuthenticated) {
                openAuthPrompt(
                  `Sign in to save "${nameLoc.value}" and sync it across your devices.`
                );
                return;
              }
              toggleSaveScheme(scheme.id, scheme.slug);
              pushToast({
                title: isSaved ? "Removed from saved schemes" : "Scheme saved",
                variant: isSaved ? "default" : "success",
              });
            }}
          >
            <Bookmark className={`w-4 h-4 ${isSaved ? "fill-current" : ""}`} />
            <span>{isSaved ? "Saved" : "Save Scheme"}</span>
          </Button>

          <ExternalOfficialLink
            url={scheme.officialPortalUrl}
            label={tDetail("officialWebsite")}
          />
        </div>
      </Card>

      {/* 7 TABS */}
      <Tabs.Root defaultValue="overview" className="space-y-5">
        <Tabs.List
          aria-label="Scheme information sections"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-surface-border"
        >
          {tabs.map((tab) => (
            <Tabs.Trigger
              key={tab.id}
              value={tab.id}
              className="min-h-[48px] px-4 py-2 rounded-t-input text-sm font-bold whitespace-nowrap border-b-2 border-transparent text-ink-muted hover:text-ink data-[state=active]:border-brand-teal data-[state=active]:text-brand-teal data-[state=active]:bg-surface-white cursor-pointer"
            >
              {tab.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        {/* TAB 1: OVERVIEW */}
        <Tabs.Content value="overview" className="space-y-5">
          <Card className="p-6 space-y-4">
            <h2 className="text-xl font-extrabold text-ink">What This Scheme Offers</h2>
            <p className="text-base text-ink leading-relaxed">
              {getLocalizedText(scheme.shortBenefit, locale).value}
            </p>
            <div className="pt-2">
              <h3 className="text-base font-bold text-ink mb-1">Who It Is For</h3>
              <p className="text-ink-muted">
                {getLocalizedText(scheme.whoIsItFor, locale).value}
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-4 pt-3 border-t border-surface-border">
              <div>
                <p className="text-xs font-bold uppercase text-ink-muted">Benefit Type</p>
                <p className="font-semibold text-ink mt-0.5">{scheme.benefitType.replace("_", " ")}</p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-ink-muted">Last Verified</p>
                <p className="font-semibold text-ink mt-0.5">
                  {scheme.isDemoSample
                    ? "Sample Data (Verify on official portal)"
                    : scheme.trust.verifiedAt
                      ? formatDateShort(scheme.trust.verifiedAt, locale)
                      : "Pending verification"}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-ink-muted">Official Portal</p>
                <p className="font-semibold text-brand-teal mt-0.5">{scheme.officialDomain}</p>
              </div>
            </div>

            <SourceDrawer sources={scheme.trust.sources} />
          </Card>
        </Tabs.Content>

        {/* TAB 2: ELIGIBILITY */}
        <Tabs.Content value="eligibility" className="space-y-5">
          <PreliminaryNotice />

          <Card className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-extrabold text-ink">Eligibility Rules in Plain Language</h2>
              {quickEval && (
                <TrustBadge
                  trustClass="PRELIMINARY"
                  label={`Quick check: ${quickEval.outcome.replace("_", " ")}`}
                />
              )}
            </div>

            {scheme.rules.length > 0 ? (
              <ul className="space-y-3">
                {scheme.rules.map((rule) => {
                  const matched = quickEval?.reasons.find((r) => r.ruleId === rule.id);
                  return (
                    <li
                      key={rule.id}
                      className="p-4 rounded-input bg-surface-sand/60 border border-surface-border flex items-start gap-3"
                    >
                      {matched?.status === "PASSED" ? (
                        <CheckCircle2 className="w-5 h-5 text-brand-teal shrink-0 mt-0.5" />
                      ) : matched?.status === "FAILED" ? (
                        <XCircle className="w-5 h-5 text-brand-terracotta shrink-0 mt-0.5" />
                      ) : (
                        <MinusCircle className="w-5 h-5 text-ink-muted shrink-0 mt-0.5" />
                      )}
                      <div className="space-y-1 flex-1">
                        <p className="font-semibold text-ink">
                          {getLocalizedText(rule.label, locale).value}
                        </p>
                        <p className="text-xs text-ink-muted">
                          Rule severity: {rule.severity} ·{" "}
                          {matched
                            ? `Your profile status: ${matched.status}`
                            : "Run wizard to check"}
                        </p>
                        {matched?.status === "FAILED" && rule.fixHint && (
                          <p className="text-xs font-semibold text-brand-terracotta pt-1">
                            Tip: {getLocalizedText(rule.fixHint, locale).value}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-ink-muted">Structured rules are awaiting verification.</p>
            )}

            {scheme.alternativeAdviceForExcluded && (
              <div className="p-4 rounded-input bg-brand-teal-soft/50 border border-brand-teal/20 text-sm">
                <span className="font-bold text-brand-teal">If you do not meet a land-title rule: </span>
                <span className="text-ink">
                  {getLocalizedText(scheme.alternativeAdviceForExcluded, locale).value}
                </span>
              </div>
            )}

            <div className="pt-2 flex flex-wrap gap-3">
              <Link
                href="/check"
                className="min-h-[48px] px-5 py-2.5 rounded-input bg-brand-teal text-white font-semibold inline-flex items-center"
              >
                Update My Answers in Eligibility Wizard
              </Link>
              <Link
                href="/check/results"
                className="min-h-[48px] px-5 py-2.5 rounded-input border border-surface-border bg-surface-white font-semibold inline-flex items-center"
              >
                See All Matched Schemes
              </Link>
            </div>

            <SourceDrawer sources={scheme.trust.sources} label="Eligibility Source Citation" />
          </Card>
        </Tabs.Content>

        {/* TAB 3: BENEFITS */}
        <Tabs.Content value="benefits" className="space-y-5">
          <Card className="p-6 space-y-4">
            <h2 className="text-xl font-extrabold text-ink">Verified Benefit Details</h2>
            <ul className="space-y-2.5 list-disc pl-5 text-ink">
              {scheme.benefitsBreakdown.map((item, idx) => (
                <li key={idx} className="leading-relaxed">
                  {getLocalizedText(item, locale).value}
                </li>
              ))}
            </ul>
            <SourceDrawer sources={scheme.trust.sources} label="Benefit Rate Source" />
          </Card>

          <BenefitEstimatorWidget scheme={scheme} />
        </Tabs.Content>

        {/* TAB 4: DOCUMENTS */}
        <Tabs.Content value="documents" className="space-y-5">
          <DocumentChecklistWidget
            schemes={[scheme]}
            title={`Document Checklist — ${nameLoc.value}`}
          />
        </Tabs.Content>

        {/* TAB 5: HOW TO APPLY */}
        <Tabs.Content value="apply" className="space-y-5">
          <ApplyGuideWidget scheme={scheme} />
        </Tabs.Content>

        {/* TAB 6: FAQS */}
        <Tabs.Content value="faqs" className="space-y-5">
          <Card className="p-6 space-y-4">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-brand-teal" />
              <h2 className="text-xl font-extrabold text-ink">Frequently Asked Questions</h2>
            </div>

            {scheme.faqs.length > 0 ? (
              <Accordion.Root type="multiple" className="space-y-2.5">
                {scheme.faqs.map((faq) => (
                  <Accordion.Item
                    key={faq.id}
                    value={faq.id}
                    className="border border-surface-border rounded-input overflow-hidden"
                  >
                    <Accordion.Header>
                      <Accordion.Trigger className="w-full min-h-[52px] px-4 py-3 text-left font-bold text-ink bg-surface-sand/50 hover:bg-surface-muted/60 flex items-center justify-between gap-3 group cursor-pointer">
                        <span>{getLocalizedText(faq.question, locale).value}</span>
                        <ChevronDown className="w-5 h-5 shrink-0 transition-transform group-data-[state=open]:rotate-180" />
                      </Accordion.Trigger>
                    </Accordion.Header>
                    <Accordion.Content className="px-4 py-3 bg-surface-white text-sm sm:text-base text-ink-muted leading-relaxed border-t border-surface-border">
                      {getLocalizedText(faq.answer, locale).value}
                    </Accordion.Content>
                  </Accordion.Item>
                ))}
              </Accordion.Root>
            ) : (
              <p className="text-ink-muted">No FAQs added for this scheme yet.</p>
            )}
          </Card>
        </Tabs.Content>

        {/* TAB 7: SOURCES AND HISTORY */}
        <Tabs.Content value="sources" className="space-y-5">
          <Card className="p-6 space-y-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-brand-teal" />
              <h2 className="text-xl font-extrabold text-ink">
                Official Sources & Verification Audit
              </h2>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 p-4 rounded-input bg-surface-sand border border-surface-border text-sm">
              <div>
                <p className="text-xs font-bold uppercase text-ink-muted">Created / Structured By</p>
                <p className="font-semibold text-ink">{scheme.createdBy}</p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-ink-muted">Verified By (Two-Person Rule)</p>
                <p className="font-semibold text-ink">
                  {scheme.isDemoSample
                    ? "Sample Data (Not officially steward-verified)"
                    : scheme.reviewedBy ?? "Pending second-person verification"}
                </p>
              </div>
            </div>

            <SourceDrawer sources={scheme.trust.sources} label="Official Gazette / Portal Sources" />

            <div className="space-y-3 pt-2">
              <h3 className="font-bold text-lg text-ink flex items-center gap-2">
                <History className="w-5 h-5 text-brand-teal" />
                Version & Change History
              </h3>
              {scheme.versions.length > 0 ? (
                <div className="space-y-2.5">
                  {scheme.versions.map((ver) => (
                    <div
                      key={ver.versionNo}
                      className="p-4 rounded-input border border-surface-border bg-surface-white space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-brand-teal text-sm">
                          {ver.versionNo} · Effective {formatDateShort(ver.effectiveFrom, locale)}
                        </span>
                        <span className="text-xs text-ink-muted">
                          Reviewed by {ver.reviewedBy}
                        </span>
                      </div>
                      <p className="text-sm text-ink">
                        {getLocalizedText(ver.changeNote, locale).value}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-ink-muted">No approved versions published yet.</p>
              )}
            </div>
          </Card>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
