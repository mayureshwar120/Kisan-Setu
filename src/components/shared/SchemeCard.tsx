"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  CalendarClock,
  Globe,
  MapPin,
} from "lucide-react";
import type { Scheme } from "@/types/domain";
import { useAppStore } from "@/lib/store/useAppStore";
import {
  cn,
  daysUntil,
  formatDateShort,
  getLocalizedText,
} from "@/lib/utils/format";
import { Card } from "@/components/ui/primitives";
import { TrustBadge } from "@/components/trust/TrustComponents";

export function SchemeCard({
  scheme,
  recommendationReason,
}: {
  scheme: Scheme;
  recommendationReason?: string;
}) {
  const locale = useAppStore((s) => s.locale);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const savedSchemeIds = useAppStore((s) => s.savedSchemeIds);
  const toggleSaveScheme = useAppStore((s) => s.toggleSaveScheme);
  const openAuthPrompt = useAppStore((s) => s.openAuthPrompt);
  const translationReviewStatus = useAppStore((s) => s.translationReviewStatus);
  const pushToast = useAppStore((s) => s.pushToast);
  const tSchemes = useTranslations("schemes");
  const tHome = useTranslations("home");
  const tGlobal = useTranslations("global");

  const isSaved = savedSchemeIds.includes(scheme.id);
  const nameLoc = getLocalizedText(scheme.name, locale);
  const benefitLoc = getLocalizedText(scheme.shortBenefit, locale);

  const reviewMeta = translationReviewStatus[scheme.id];
  const isDraftLoc =
    (locale === "hi" &&
      (scheme.name.hiReviewed === false || (reviewMeta && !reviewMeta.hiReviewed))) ||
    (locale === "mr" &&
      (scheme.name.mrReviewed === false || (reviewMeta && !reviewMeta.mrReviewed)));

  const remainingDays = daysUntil(scheme.deadline);
  const isDemoSample = Boolean(scheme.isDemoSample);
  const isUnverified =
    !isDemoSample &&
    (scheme.isDemoFixture ||
      scheme.trust.verificationState === "UNVERIFIED" ||
      scheme.trust.verificationState === "UNDER_REVIEW");
  const isStale = !isDemoSample && scheme.trust.verificationState === "STALE";

  const statusBadge = () => {
    switch (scheme.status) {
      case "OPEN":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-brand-teal-soft text-brand-teal">
            {tSchemes("openStatus")}
          </span>
        );
      case "ONGOING":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-brand-teal-soft text-brand-teal">
            {tSchemes("ongoingStatus")}
          </span>
        );
      case "CLOSED":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-surface-muted text-ink-muted">
            {tSchemes("closedStatus")}
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-brand-turmeric-soft text-ink">
            {tSchemes("upcomingStatus")}
          </span>
        );
    }
  };

  return (
    <Card
      className={cn(
        "p-5 flex flex-col justify-between gap-4 transition-shadow hover:shadow-elevated",
        isDemoSample && "border-2 border-brand-turmeric bg-brand-turmeric-soft/15",
        isUnverified && "border-2 border-brand-terracotta bg-brand-terracotta-soft/20",
        isStale && "border-brand-turmeric"
      )}
    >
      <div className="space-y-3">
        {/* Level, Status, and Save Button */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-surface-sand border border-surface-border text-ink">
              {scheme.level === "CENTRAL" ? (
                <Globe className="w-3.5 h-3.5 text-brand-teal" />
              ) : (
                <MapPin className="w-3.5 h-3.5 text-brand-terracotta" />
              )}
              {scheme.level === "CENTRAL"
                ? tSchemes("centralLevel")
                : `${tSchemes("stateLevel")} (${scheme.stateCode})`}
            </span>
            {statusBadge()}
          </div>

          <button
            type="button"
            onClick={() => {
              if (!isAuthenticated) {
                openAuthPrompt(
                  `Sign in to save "${nameLoc.value}" and access your saved schemes on any device.`
                );
                return;
              }
              toggleSaveScheme(scheme.id, scheme.slug);
              pushToast({
                title: isSaved ? "Removed from saved schemes" : "Scheme saved to your list",
                description: nameLoc.value,
                variant: isSaved ? "default" : "success",
              });
            }}
            aria-pressed={isSaved}
            aria-label={isSaved ? "Unsave scheme" : "Save scheme"}
            className={cn(
              "min-h-[44px] min-w-[44px] px-3 rounded-input border inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer shrink-0",
              isSaved
                ? "bg-brand-turmeric text-ink border-brand-turmeric"
                : "bg-surface-white text-ink-muted border-surface-border hover:bg-surface-muted"
            )}
          >
            <Bookmark className={cn("w-4 h-4", isSaved && "fill-current")} />
            <span className="hidden sm:inline">
              {isSaved ? tHome("savedScheme") : tHome("saveScheme")}
            </span>
          </button>
        </div>

        {/* Title & Benefit */}
        <div>
          <Link href={`/schemes/${scheme.slug}`} className="group">
            <h3 className="text-lg font-bold text-ink group-hover:text-brand-teal transition-colors leading-snug">
              {nameLoc.value}
            </h3>
          </Link>
          {locale !== "en" && (
            <p className="text-xs text-ink-subtle mt-0.5">{scheme.name.en}</p>
          )}
          <p className="text-sm sm:text-base text-ink-muted mt-2 leading-relaxed">
            {benefitLoc.value}
          </p>
        </div>

        {recommendationReason && (
          <p className="text-xs font-semibold text-brand-teal bg-brand-teal-soft/60 px-3 py-1.5 rounded-input">
            Matched because: {recommendationReason}
          </p>
        )}

        {isDraftLoc && (
          <p className="text-xs font-medium text-[#8C5A00] bg-brand-turmeric-soft px-2.5 py-1 rounded">
            {tGlobal("draftTranslationNotice")}
          </p>
        )}
      </div>

      {/* Footer Trust & Deadline */}
      <div className="pt-3 border-t border-surface-border/70 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {isDemoSample ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold bg-brand-turmeric-soft text-ink border border-brand-turmeric">
              <AlertTriangle className="w-3.5 h-3.5 text-[#8C5A00]" />
              DEMO — NOT REAL GOVERNMENT SCHEMES
            </span>
          ) : isUnverified ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-brand-terracotta-soft text-brand-terracotta border border-brand-terracotta">
              <AlertTriangle className="w-3.5 h-3.5" />
              Not Yet Verified (Demo)
            </span>
          ) : isStale ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-brand-turmeric-soft text-ink border border-brand-turmeric">
              <AlertTriangle className="w-3.5 h-3.5 text-[#8C5A00]" />
              Needs re-check · {scheme.trust.verifiedAt ? formatDateShort(scheme.trust.verifiedAt, locale) : ""}
            </span>
          ) : (
            <TrustBadge
              trustClass="VERIFIED"
              label="Verified"
              date={scheme.trust.verifiedAt}
            />
          )}

          {scheme.deadline && scheme.status === "OPEN" && (
            <span
              className={cn(
                "inline-flex items-center gap-1 text-xs font-semibold",
                remainingDays !== null && remainingDays <= 21
                  ? "text-brand-terracotta"
                  : "text-ink-muted"
              )}
            >
              <CalendarClock className="w-3.5 h-3.5" />
              Due {formatDateShort(scheme.deadline, locale)}
            </span>
          )}
        </div>

        <Link
          href={`/schemes/${scheme.slug}`}
          className="w-full min-h-[48px] px-4 py-2 rounded-input bg-brand-teal-soft text-brand-teal font-semibold text-sm hover:bg-brand-teal hover:text-white transition-colors inline-flex items-center justify-between"
        >
          <span>{tHome("viewDetails")}</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </Card>
  );
}
