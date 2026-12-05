"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { useSchemesQuery } from "@/lib/api/queries";
import { getLocalizedText } from "@/lib/utils/format";
import { DocumentChecklistWidget } from "@/components/shared/DocumentChecklistWidget";
import {
  BackendUnavailableCard,
  SampleDataBadge,
} from "@/components/shared/DemoModeControls";
import {
  Card,
  EmptyState,
  SkeletonCard,
} from "@/components/ui/primitives";

export default function CombinedChecklistPage() {
  const locale = useAppStore((s) => s.locale);
  const demoMode = useAppStore((s) => s.demoMode);
  const savedSchemeIds = useAppStore((s) => s.savedSchemeIds);
  const { data, isLoading, isError, refetch } = useSchemesQuery({
    verification: "VERIFIED_ONLY",
    limit: 50,
  });

  const verifiedSchemes = useMemo(() => data?.items ?? [], [data?.items]);
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null);

  const resolvedSelectedIds = useMemo(() => {
    if (selectedIds !== null) return selectedIds;
    if (savedSchemeIds.length > 0) return savedSchemeIds;
    return verifiedSchemes.slice(0, 2).map((s) => s.id);
  }, [selectedIds, savedSchemeIds, verifiedSchemes]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const current = prev ?? resolvedSelectedIds;
      return current.includes(id)
        ? current.filter((x) => x !== id)
        : [...current, id];
    });
  };

  const activeSchemes = verifiedSchemes.filter((s) =>
    resolvedSelectedIds.includes(s.id)
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-brand-teal font-bold text-sm">
          <ClipboardCheck className="w-5 h-5" />
          <span>Document Preparation</span>
          {demoMode && <SampleDataBadge />}
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
          Combined Document Checklist Across Schemes
        </h1>
        <p className="text-ink-muted">
          Select the schemes you plan to apply for to see one deduplicated list of documents (such as 7/12 Extract and Aadhaar-seeded Bank Passbook).
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : isError ? (
        <BackendUnavailableCard
          message="Could not fetch verified schemes for document checklists."
          onRetry={() => refetch()}
        />
      ) : verifiedSchemes.length === 0 ? (
        <EmptyState
          title="No verified schemes published yet"
          body="Document checklists will appear once verified schemes are published to the database."
        />
      ) : (
        <>
          <Card className="p-5 space-y-3 no-print">
            <h2 className="font-bold text-base text-ink">
              Select Schemes to Combine ({resolvedSelectedIds.length} selected)
            </h2>
            <div className="flex flex-wrap gap-2">
              {verifiedSchemes.map((s) => {
                const checked = resolvedSelectedIds.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleSelect(s.id)}
                    aria-pressed={checked}
                    className={`min-h-[44px] px-3.5 py-2 rounded-input border text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                      checked
                        ? "bg-brand-teal text-white border-brand-teal"
                        : "bg-surface-white text-ink border-surface-border hover:bg-surface-muted"
                    }`}
                  >
                    {getLocalizedText(s.name, locale).value}
                  </button>
                );
              })}
            </div>
          </Card>

          {activeSchemes.length > 0 ? (
            <DocumentChecklistWidget
              schemes={activeSchemes}
              title={`Combined Checklist (${activeSchemes.length} Scheme${activeSchemes.length > 1 ? "s" : ""})`}
            />
          ) : (
            <EmptyState
              title="No schemes selected"
              body="Select at least one scheme above to generate your combined document checklist."
              action={
                <Link
                  href="/schemes"
                  className="min-h-[48px] px-5 py-2.5 rounded-input bg-brand-teal text-white font-semibold inline-flex items-center"
                >
                  Browse Schemes
                </Link>
              }
            />
          )}
        </>
      )}
    </div>
  );
}
