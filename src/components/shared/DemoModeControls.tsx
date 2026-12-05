"use client";

import React from "react";
import { AlertTriangle, Database, FlaskConical, RefreshCw } from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { DEMO_BANNER_LABEL } from "@/lib/demo-data/demoDataset";
import { Button, Card } from "@/components/ui/primitives";

export function DemoModeTopBanner() {
  const demoMode = useAppStore((s) => s.demoMode);
  const setDemoMode = useAppStore((s) => s.setDemoMode);
  const backendDatabaseStatus = useAppStore((s) => s.backendDatabaseStatus);

  if (demoMode) {
    return (
      <div
        role="status"
        className="bg-brand-turmeric-soft border-b-2 border-brand-turmeric text-ink text-xs sm:text-sm py-2 px-4"
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold">
            <FlaskConical className="w-4 h-4 text-[#8C5A00] shrink-0" />
            <span>
              <strong>{DEMO_BANNER_LABEL}</strong> · Viewing sample demonstration
              data (no live PostgreSQL database connected; accounts &amp; saves disabled).
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDemoMode(false)}
            className="px-3 py-1 rounded-input border border-ink/25 bg-surface-white hover:bg-surface-muted text-xs font-bold text-ink cursor-pointer shrink-0"
          >
            {backendDatabaseStatus === "CONNECTED"
              ? "Switch to Live Database"
              : "Exit Demo Mode"}
          </button>
        </div>
      </div>
    );
  }

  if (
    backendDatabaseStatus === "NOT_CONFIGURED" ||
    backendDatabaseStatus === "UNAVAILABLE"
  ) {
    return (
      <div
        role="status"
        className="bg-surface-muted border-b border-surface-border text-ink text-xs sm:text-sm py-2 px-4"
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-brand-terracotta shrink-0" />
            <span>
              PostgreSQL database is{" "}
              {backendDatabaseStatus === "NOT_CONFIGURED"
                ? "not configured"
                : "currently unreachable"}
              . Live schemes &amp; sign-in are unavailable.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDemoMode(true)}
            className="px-3 py-1 rounded-input bg-brand-teal text-white hover:bg-brand-teal-dark text-xs font-bold cursor-pointer shrink-0"
          >
            Open Demonstration Mode (Sample Data)
          </button>
        </div>
      </div>
    );
  }

  return null;
}

export function DemoModeInlineNotice({ context }: { context?: string }) {
  const demoMode = useAppStore((s) => s.demoMode);
  if (!demoMode) return null;

  return (
    <div
      role="note"
      className="p-3.5 rounded-card bg-brand-turmeric-soft/70 border border-brand-turmeric flex items-start gap-2.5 text-xs sm:text-sm text-ink"
    >
      <AlertTriangle className="w-4 h-4 text-[#8C5A00] shrink-0 mt-0.5" />
      <div>
        <p className="font-extrabold">{DEMO_BANNER_LABEL}</p>
        <p className="text-ink-muted mt-0.5">
          {context ??
            "Showing clearly labelled sample data for frontend demonstration only. Connect PostgreSQL and disable Demonstration Mode for live verified government schemes."}
        </p>
      </div>
    </div>
  );
}

export function BackendUnavailableCard({
  title = "Live Database Not Connected",
  message,
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  const setDemoMode = useAppStore((s) => s.setDemoMode);
  const backendDatabaseStatus = useAppStore((s) => s.backendDatabaseStatus);

  return (
    <Card className="p-6 sm:p-8 max-w-2xl mx-auto border-brand-turmeric bg-surface-white space-y-4 text-center">
      <div className="w-12 h-12 rounded-full bg-brand-turmeric-soft text-[#8C5A00] flex items-center justify-center mx-auto">
        <Database className="w-6 h-6" />
      </div>
      <div className="space-y-1.5">
        <h3 className="text-lg font-extrabold text-ink">{title}</h3>
        <p className="text-sm text-ink-muted">
          {message ??
            (backendDatabaseStatus === "NOT_CONFIGURED"
              ? "PostgreSQL (DATABASE_URL) is not configured in this deployment yet. You can preview all public screens using clearly labelled Demonstration Mode sample data."
              : "Could not reach the backend database API right now. You can retry or preview the interface in Demonstration Mode.")}
        </p>
      </div>
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
        <Button
          type="button"
          variant="primary"
          onClick={() => setDemoMode(true)}
        >
          <FlaskConical className="w-4 h-4" />
          <span>Load Demonstration Mode (Sample Data)</span>
        </Button>
        {onRetry && (
          <Button type="button" variant="outline" onClick={onRetry}>
            <RefreshCw className="w-4 h-4" />
            <span>Retry Live API</span>
          </Button>
        )}
      </div>
      <p className="text-[11px] font-semibold text-ink-subtle">
        Demonstration Mode uses {DEMO_BANNER_LABEL} sample records and never mixes
        them with real database data.
      </p>
    </Card>
  );
}
