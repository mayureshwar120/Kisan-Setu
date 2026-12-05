"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, BookmarkX, ClipboardCheck, ExternalLink } from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { useSchemesQuery } from "@/lib/api/queries";
import { formatDateShort, getLocalizedText } from "@/lib/utils/format";
import { TrustBadge } from "@/components/trust/TrustComponents";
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

export default function SavedSchemesPage() {
  const locale = useAppStore((s) => s.locale);
  const savedSchemeIds = useAppStore((s) => s.savedSchemeIds);
  const toggleSaveScheme = useAppStore((s) => s.toggleSaveScheme);
  const pushToast = useAppStore((s) => s.pushToast);

  const { data, isLoading, isError, refetch } = useSchemesQuery({
    verification: "VERIFIED_DEFAULT",
    limit: 50,
  });

  const allSchemes = data?.items ?? [];
  const savedSchemes = allSchemes.filter(
    (s) => savedSchemeIds.includes(s.id) || savedSchemeIds.includes(s.slug)
  );
  const unresolvedSavedIds = savedSchemeIds.filter(
    (id) => !savedSchemes.some((s) => s.id === id || s.slug === id)
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">Saved Schemes</h1>
        <p className="text-sm text-ink-muted mt-1">
          If a saved scheme&apos;s verification status or benefit ceiling changes, we show the update alert right here.
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : isError ? (
        <BackendUnavailableCard
          message="Saved schemes sync with the live scheme registry once connected."
          onRetry={() => refetch()}
        />
      ) : savedSchemeIds.length === 0 ? (
        <EmptyState
          title="No saved schemes yet"
          body="Save schemes while exploring or after checking eligibility so you can return to their checklists anytime."
          action={
            <Link
              href="/schemes"
              className="min-h-[48px] px-5 py-2.5 rounded-input bg-brand-teal text-white font-semibold inline-flex items-center"
            >
              Explore Schemes
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {savedSchemes.map((s) => {
            const latestVer = s.versions[0];
            return (
              <Card key={s.id} className="p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {s.isDemoSample ? (
                        <SampleDataBadge />
                      ) : s.trust.verificationState === "STALE" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-turmeric-soft text-ink">
                          <AlertTriangle className="w-3.5 h-3.5 text-[#8C5A00]" />
                          Status changed: Marked Stale (Needs Re-verification)
                        </span>
                      ) : (
                        <TrustBadge
                          trustClass="VERIFIED"
                          date={s.trust.verifiedAt}
                        />
                      )}
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-surface-sand border border-surface-border">
                        {s.status}
                      </span>
                    </div>
                    <Link href={`/schemes/${s.slug}`}>
                      <h2 className="text-lg font-extrabold text-ink hover:text-brand-teal">
                        {getLocalizedText(s.name, locale).value}
                      </h2>
                    </Link>
                    <p className="text-sm text-ink-muted">
                      {getLocalizedText(s.shortBenefit, locale).value}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      href={`/schemes/${s.slug}`}
                      className="min-h-[44px] px-4 py-2 rounded-input bg-brand-teal text-white text-sm font-semibold inline-flex items-center gap-1.5"
                    >
                      <span>Open Scheme</span>
                      <ExternalLink className="w-4 h-4" />
                    </Link>
                    <Link
                      href={`/checklist?scheme=${s.slug}`}
                      className="min-h-[44px] px-3.5 py-2 rounded-input border border-surface-border bg-surface-white text-sm font-semibold inline-flex items-center gap-1.5"
                    >
                      <ClipboardCheck className="w-4 h-4 text-brand-teal" />
                      <span>Checklist</span>
                    </Link>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        toggleSaveScheme(s.id, s.slug);
                        pushToast({ title: "Updating saved schemes..." });
                      }}
                    >
                      <BookmarkX className="w-4 h-4 text-brand-terracotta" />
                      <span>Remove</span>
                    </Button>
                  </div>
                </div>

                {latestVer && (
                  <p className="text-xs bg-surface-sand p-2.5 rounded-input text-ink-muted">
                    <strong>Latest Change ({formatDateShort(latestVer.effectiveFrom, locale)}):</strong>{" "}
                    {getLocalizedText(latestVer.changeNote, locale).value}
                  </p>
                )}
              </Card>
            );
          })}

          {unresolvedSavedIds.map((rawId) => (
            <Card key={rawId} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-sm text-ink">Saved Reference: {rawId}</p>
                <p className="text-xs text-ink-muted">
                  This scheme version is currently unverified, expired, or awaiting re-verification.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => toggleSaveScheme(rawId)}
              >
                <BookmarkX className="w-4 h-4 text-brand-terracotta" />
                <span>Remove</span>
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
