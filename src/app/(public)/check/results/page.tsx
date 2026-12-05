"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  PlusCircle,
  XCircle,
} from "lucide-react";
import { useEligibilityQuery } from "@/lib/api/queries";
import { useAppStore } from "@/lib/store/useAppStore";
import type { EligibilityOutcome, SchemeEligibilityResult } from "@/types/domain";
import { formatInr, getLocalizedText } from "@/lib/utils/format";
import { AudioReaderButton } from "@/components/layout/GlobalControls";
import {
  BackendUnavailableCard,
  DemoModeInlineNotice,
} from "@/components/shared/DemoModeControls";
import { PreliminaryNotice, TrustBadge } from "@/components/trust/TrustComponents";
import {
  Button,
  Card,
  EmptyState,
  SkeletonCard,
} from "@/components/ui/primitives";

export default function EligibilityResultsPage() {
  const tRes = useTranslations("results");
  const locale = useAppStore((s) => s.locale);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const wizardProfile = useAppStore((s) => s.wizardProfile);
  const savedSchemeIds = useAppStore((s) => s.savedSchemeIds);
  const toggleSaveScheme = useAppStore((s) => s.toggleSaveScheme);
  const addTrackedApplication = useAppStore((s) => s.addTrackedApplication);
  const saveEligibilityCheckHistory = useAppStore(
    (s) => s.saveEligibilityCheckHistory
  );
  const openAuthPrompt = useAppStore((s) => s.openAuthPrompt);
  const pushToast = useAppStore((s) => s.pushToast);
  const [historySaved, setHistorySaved] = React.useState(false);
  const [savingHistory, setSavingHistory] = React.useState(false);

  const { data: results, isLoading, isError, refetch } = useEligibilityQuery(wizardProfile);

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
          message="Could not evaluate eligibility against the backend API right now."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const allResults = results ?? [];
  if (allResults.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 space-y-6">
        <PreliminaryNotice />
        <EmptyState
          title="No verified schemes available for evaluation"
          body="Verified schemes have not yet been published to the database. Please check back later."
          action={
            <Link
              href="/schemes"
              className="min-h-[48px] px-5 py-2.5 rounded-input bg-brand-teal text-white font-semibold inline-flex items-center"
            >
              Browse Schemes
            </Link>
          }
        />
      </div>
    );
  }
  const groups: {
    key: EligibilityOutcome;
    title: string;
    desc: string;
    tone: string;
  }[] = [
    {
      key: "LIKELY",
      title: tRes("likely"),
      desc: "All checked rules matched your answers.",
      tone: "border-l-brand-teal",
    },
    {
      key: "MAYBE",
      title: tRes("maybe"),
      desc: "Passed key rules, though some optional details were skipped.",
      tone: "border-l-trust-preliminary-fg",
    },
    {
      key: "ALMOST",
      title: tRes("almost"),
      desc: "Close to qualifying — resolve the flagged item (e.g. bank NPCI seeding) to become viable.",
      tone: "border-l-brand-turmeric",
    },
    {
      key: "CANNOT_TELL",
      title: tRes("cannotTell"),
      desc: "Too many required details were skipped to run a reliable check.",
      tone: "border-l-ink-muted",
    },
    {
      key: "NOT_ELIGIBLE",
      title: tRes("notEligible"),
      desc: "One or more hard rules did not match or the scheme cycle is currently closed.",
      tone: "border-l-brand-terracotta",
    },
  ];

  const countByOutcome = (k: EligibilityOutcome) =>
    allResults.filter((r) => r.outcome === k).length;

  const summarySpeech = `Preliminary check complete. You have ${countByOutcome("LIKELY")} likely eligible schemes, ${countByOutcome("MAYBE")} may be eligible, and ${countByOutcome("ALMOST")} almost eligible schemes. Remember, the government department decides final eligibility.`;

  const renderCard = (item: SchemeEligibilityResult, tone: string) => {
    const isSaved = savedSchemeIds.includes(item.scheme.id);
    const passed = item.reasons.filter((r) => r.status === "PASSED");
    const failed = item.reasons.filter((r) => r.status === "FAILED");
    const unknown = item.reasons.filter((r) => r.status === "UNKNOWN");

    return (
      <Card key={item.scheme.id} className={`p-5 space-y-4 border-l-4 ${tone}`}>
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <TrustBadge
                trustClass="PRELIMINARY"
                label={`${item.outcome.replace("_", " ")} · Ruleset ${item.rulesetVersion}`}
              />
              {item.scheme.trust.verificationState === "STALE" && (
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-brand-turmeric-soft text-ink">
                  Data re-verification due
                </span>
              )}
            </div>
            <Link href={`/schemes/${item.scheme.slug}`}>
              <h3 className="text-lg sm:text-xl font-extrabold text-ink hover:text-brand-teal">
                {getLocalizedText(item.scheme.name, locale).value}
              </h3>
            </Link>
            <p className="text-sm text-ink-muted">
              {getLocalizedText(item.scheme.shortBenefit, locale).value}
            </p>
          </div>

          {item.estimatedBenefit && (
            <div className="p-3 rounded-input bg-trust-estimate-bg border border-trust-estimate-border shrink-0 md:text-right">
              <p className="text-[11px] font-bold uppercase text-trust-estimate-fg">
                Estimate · Not a guarantee
              </p>
              <p className="text-lg font-extrabold text-ink">
                {item.estimatedBenefit.min === item.estimatedBenefit.max
                  ? formatInr(item.estimatedBenefit.max)
                  : `${formatInr(item.estimatedBenefit.min)} – ${formatInr(item.estimatedBenefit.max)}`}
              </p>
            </div>
          )}
        </div>

        {/* Rule Breakdown */}
        <div className="grid gap-3 md:grid-cols-3 text-xs sm:text-sm">
          <div className="p-3 rounded-input bg-surface-sand/60 space-y-1">
            <p className="font-bold text-brand-teal flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" />
              {tRes("rulesPassed")} ({passed.length})
            </p>
            {passed.length > 0 ? (
              <ul className="space-y-1 text-ink-muted">
                {passed.map((r) => (
                  <li key={r.ruleId}>• {getLocalizedText(r.label, locale).value}</li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-subtle">None matched yet</p>
            )}
          </div>

          <div className="p-3 rounded-input bg-surface-sand/60 space-y-1">
            <p className="font-bold text-brand-terracotta flex items-center gap-1">
              <XCircle className="w-4 h-4" />
              {tRes("rulesFailed")} ({failed.length})
            </p>
            {failed.length > 0 ? (
              <ul className="space-y-1 text-ink-muted">
                {failed.map((r) => (
                  <li key={r.ruleId}>
                    • {getLocalizedText(r.label, locale).value}
                    {r.fixHint && (
                      <span className="block text-xs font-semibold text-brand-teal mt-0.5">
                        → {getLocalizedText(r.fixHint, locale).value}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-subtle">No conflicts found</p>
            )}
          </div>

          <div className="p-3 rounded-input bg-surface-sand/60 space-y-1">
            <p className="font-bold text-ink flex items-center gap-1">
              <HelpCircle className="w-4 h-4 text-ink-muted" />
              {tRes("missingInfo")} ({unknown.length})
            </p>
            {item.missingFields.length > 0 ? (
              <ul className="space-y-1 text-ink-muted">
                {item.missingFields.map((m) => (
                  <li key={m.field}>• {m.whyItMatters}</li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-subtle">All needed fields answered</p>
            )}
          </div>
        </div>

        {/* Constructive alternative for excluded / tenant farmers */}
        {item.outcome === "NOT_ELIGIBLE" && item.scheme.alternativeAdviceForExcluded && (
          <div className="p-3 rounded-input bg-brand-teal-soft/50 border border-brand-teal/20 text-xs sm:text-sm flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-brand-teal shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-brand-teal">What you can do instead: </span>
              <span>{getLocalizedText(item.scheme.alternativeAdviceForExcluded, locale).value}</span>
            </div>
          </div>
        )}

        {/* Next Step & Actions */}
        <div className="pt-2 border-t border-surface-border flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs sm:text-sm font-semibold text-ink">
            Next step: <span className="text-brand-teal">{item.nextStepLabel}</span>
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/schemes/${item.scheme.slug}`}
              className="min-h-[44px] px-4 py-2 rounded-input bg-brand-teal text-white text-sm font-semibold inline-flex items-center"
            >
              View Scheme
            </Link>
            <Button
              type="button"
              variant={isSaved ? "accent" : "outline"}
              size="sm"
              onClick={() => {
                if (!isAuthenticated) {
                  openAuthPrompt(
                    "Sign in to save schemes to your account and access them across devices."
                  );
                  return;
                }
                toggleSaveScheme(item.scheme.id, item.scheme.slug);
                pushToast({
                  title: isSaved ? "Removed from saved" : "Scheme saved",
                  variant: "success",
                });
              }}
            >
              <Bookmark className="w-4 h-4" />
              <span>{isSaved ? "Saved" : "Save"}</span>
            </Button>
            <Link
              href={`/checklist?scheme=${item.scheme.slug}`}
              className="min-h-[44px] px-3.5 py-2 rounded-input border border-surface-border bg-surface-white text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <ClipboardCheck className="w-4 h-4 text-brand-teal" />
              <span>{tRes("openChecklist")}</span>
            </Link>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={async () => {
                if (!isAuthenticated) {
                  openAuthPrompt(
                    "Sign in to track applications in your personal board across devices."
                  );
                  return;
                }
                const createdId = await addTrackedApplication({
                  schemeId: item.scheme.id,
                  schemeSlug: item.scheme.slug,
                  schemeName: item.scheme.name,
                  stage: "SCHEDULED",
                  nextAction: "Prepare documents from checklist",
                });
                if (createdId) {
                  pushToast({
                    title: "Added to My Applications (Scheduled)",
                    description: "Open My Account → Applications to track progress.",
                    variant: "success",
                  });
                }
              }}
            >
              <PlusCircle className="w-4 h-4" />
              <span>{tRes("addToBoard")}</span>
            </Button>
          </div>
        </div>
      </Card>
    );
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/check"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-teal hover:underline mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Edit My Wizard Answers</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
            {tRes("title")}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={historySaved ? "secondary" : "outline"}
            size="sm"
            disabled={historySaved || savingHistory}
            onClick={async () => {
              if (!isAuthenticated) {
                openAuthPrompt(
                  "Sign in to save your eligibility check history to your account."
                );
                return;
              }
              if (savingHistory) return;
              setSavingHistory(true);
              try {
                const counts: Record<string, number> = {};
                for (const g of groups) {
                  counts[g.key] = countByOutcome(g.key);
                }
                const ok = await saveEligibilityCheckHistory({
                  profileSnapshot: wizardProfile,
                  rulesetVersion: allResults[0]?.rulesetVersion ?? "v1.0",
                  summaryCounts: counts,
                  matchedSchemeSlugs: allResults
                    .filter((r) => r.outcome === "LIKELY" || r.outcome === "MAYBE")
                    .map((r) => r.scheme.slug),
                });
                if (ok) {
                  setHistorySaved(true);
                  pushToast({
                    title: "Eligibility check saved to your history",
                    variant: "success",
                  });
                }
              } finally {
                setSavingHistory(false);
              }
            }}
          >
            <Bookmark className="w-4 h-4" />
            <span>
              {savingHistory
                ? "Saving..."
                : historySaved
                  ? "Saved to History"
                  : "Save Check History"}
            </span>
          </Button>
          <AudioReaderButton text={summarySpeech} label="Read Results Aloud" />
        </div>
      </div>

      {/* Mandatory Persistent Preliminary Banner */}
      <DemoModeInlineNotice context="Preliminary eligibility check below is evaluated against DEMO — NOT REAL GOVERNMENT SCHEMES sample data because no live PostgreSQL database is connected." />
      <PreliminaryNotice />

      {/* Summary Counts */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {groups.map((g) => (
          <Card key={g.key} className="p-3.5 text-center">
            <p className="text-2xl font-extrabold text-brand-teal">
              {countByOutcome(g.key)}
            </p>
            <p className="text-xs font-bold text-ink mt-0.5">{g.title}</p>
          </Card>
        ))}
      </div>

      {/* Grouped Results */}
      <div className="space-y-10">
        {groups.map((g) => {
          const items = allResults.filter((r) => r.outcome === g.key);
          if (items.length === 0) return null;
          return (
            <section key={g.key} className="space-y-4">
              <div>
                <h2 className="text-xl font-extrabold text-ink">
                  {g.title} ({items.length})
                </h2>
                <p className="text-sm text-ink-muted">{g.desc}</p>
              </div>
              <div className="space-y-4">
                {items.map((item) => renderCard(item, g.tone))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
