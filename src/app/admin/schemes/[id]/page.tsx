"use client";

import React from "react";
import Link from "next/link";
import { EmptyState } from "@/components/ui/primitives";

export default function AdminEditSchemePage() {
  return (
    <EmptyState
      title="Manage Scheme Versions via Imports & Bulk Review"
      body="Scheme creation and review workflows are connected to the official import pipeline and two-person verification queue."
      action={
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/review"
            className="min-h-[44px] px-4 py-2 rounded-input bg-brand-teal text-white font-semibold"
          >
            Open Review Queue
          </Link>
          <Link
            href="/admin/schemes"
            className="min-h-[44px] px-4 py-2 rounded-input border border-surface-border bg-surface-white text-ink font-semibold"
          >
            Back to Schemes
          </Link>
        </div>
      }
    />
  );
}
