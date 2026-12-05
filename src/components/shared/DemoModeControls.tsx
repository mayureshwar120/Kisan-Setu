"use client";

import React from "react";
import { Compass, Info, RefreshCw, Sparkles } from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { Button, Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils/format";

/**
 * Small, subtle indicator displayed only alongside sample preview records so
 * fictional/sample schemes are never presented as officially verified truth.
 */
export function SampleDataBadge({
  label = "Sample Data",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span
      title="Sample preview data for demonstration. Confirm latest eligibility and rules on the official government portal."
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-sand text-ink-muted border border-surface-border leading-tight",
        className
      )}
    >
      <Info className="w-3.5 h-3.5 text-brand-teal shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

/**
 * Clean, intentional empty/unavailable state shown on data-dependent pages
 * when no live scheme registry is connected yet.
 */
export function BackendUnavailableCard({
  title = "Scheme Registry Preview",
  message,
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  const setDemoMode = useAppStore((s) => s.setDemoMode);

  return (
    <Card className="p-8 sm:p-10 max-w-xl mx-auto text-center space-y-5">
      <div className="w-14 h-14 rounded-full bg-brand-teal-soft text-brand-teal flex items-center justify-center mx-auto">
        <Compass className="w-7 h-7" />
      </div>
      <div className="space-y-2">
        <h3 className="text-xl font-extrabold text-ink">{title}</h3>
        <p className="text-sm sm:text-base text-ink-muted leading-relaxed">
          {message ??
            "Official verified scheme records will appear here once the live verification registry is connected. You can preview the complete discovery, eligibility check, and document checklist experience using sample data."}
        </p>
      </div>
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
        <Button
          type="button"
          variant="primary"
          onClick={() => setDemoMode(true)}
        >
          <Sparkles className="w-4 h-4" />
          <span>Explore Sample Data</span>
        </Button>
        {onRetry && (
          <Button type="button" variant="outline" onClick={onRetry}>
            <RefreshCw className="w-4 h-4" />
            <span>Refresh</span>
          </Button>
        )}
      </div>
    </Card>
  );
}
