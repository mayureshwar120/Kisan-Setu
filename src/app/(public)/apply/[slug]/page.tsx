"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useSchemeDetailQuery } from "@/lib/api/queries";
import { useAppStore } from "@/lib/store/useAppStore";
import { getLocalizedText } from "@/lib/utils/format";
import { ApplyGuideWidget } from "@/components/shared/ApplyGuideWidget";
import {
  BackendUnavailableCard,
  SampleDataBadge,
} from "@/components/shared/DemoModeControls";
import { EmptyState, SkeletonCard } from "@/components/ui/primitives";
import { TrustBadge } from "@/components/trust/TrustComponents";

export default function DedicatedApplyGuidePage() {
  const params = useParams<{ slug: string }>();
  const { data: scheme, isLoading, isError, refetch } = useSchemeDetailQuery(params.slug);
  const locale = useAppStore((s) => s.locale);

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
          message="Unable to load this apply guide because the backend database is not connected."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  if (!scheme) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <EmptyState
          title="Apply guide not found"
          body="Could not find this scheme."
          action={
            <Link href="/schemes" className="min-h-[48px] px-5 py-2.5 rounded-input bg-brand-teal text-white font-semibold inline-flex items-center">
              Browse Schemes
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/schemes/${scheme.slug}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-teal hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Scheme Details</span>
        </Link>
        {scheme.isDemoSample ? (
          <SampleDataBadge />
        ) : (
          <TrustBadge trustClass="VERIFIED" date={scheme.trust.verifiedAt} />
        )}
      </div>

      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
          How to Apply: {getLocalizedText(scheme.name, locale).value}
        </h1>
        <p className="text-ink-muted mt-1">
          Follow the verified online or offline track below. KisanSetu never submits applications on your behalf.
        </p>
      </div>

      <ApplyGuideWidget scheme={scheme} />
    </div>
  );
}
