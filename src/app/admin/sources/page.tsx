"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  DownloadCloud,
  ExternalLink,
  KeyRound,
  Link2,
  RefreshCw,
} from "lucide-react";
import { adminClient } from "@/lib/api/adminClient";
import { useAppStore } from "@/lib/store/useAppStore";
import { GOVERNMENT_SOURCE_REGISTRY } from "@/integrations/government/shared/source-registry";
import type { AdminSourceRecord } from "@/types/domain";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  SkeletonCard,
} from "@/components/ui/primitives";

export default function AdminSourcesPage() {
  const pushToast = useAppStore((s) => s.pushToast);
  const [sources, setSources] = useState<AdminSourceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminClient.getSources();
      setSources(res.sources);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load official sources."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleLinkHealthCheck = async () => {
    if (checkingHealth) return;
    setCheckingHealth(true);
    try {
      const res = await adminClient.runLinkHealthCheck();
      pushToast({
        title: "Link Health Check Complete",
        description: `Checked ${res.checkedCount} official portal links against the domain allowlist.`,
        variant: "success",
      });
      await load();
    } catch (err) {
      pushToast({
        title: "Link health check failed",
        description: err instanceof Error ? err.message : "Backend API unavailable.",
        variant: "error",
      });
    } finally {
      setCheckingHealth(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">
            Government Sources, Connectors & Link Health
          </h1>
          <p className="text-sm text-ink-muted">
            Monitor official government API connectors, access permissions, HTTP link health, and source document diffs.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/imports"
            className="min-h-[44px] px-4 py-2 rounded-input border border-surface-border bg-surface-white text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-surface-sand"
          >
            <DownloadCloud className="w-4 h-4 text-brand-teal" />
            <span>Import Preview & Sync Queue</span>
          </Link>
          <Button
            type="button"
            variant="primary"
            disabled={checkingHealth}
            onClick={() => void handleLinkHealthCheck()}
          >
            <RefreshCw className="w-4 h-4" />
            <span>{checkingHealth ? "Checking..." : "Run Link Health Check"}</span>
          </Button>
        </div>
      </div>

      {/* Official Government Source Connectors Registry */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold text-lg text-ink">
            Official Government Source Connectors & Access Requirements
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {GOVERNMENT_SOURCE_REGISTRY.map((connector) => {
            const isManual =
              connector.accessMode === "MANUAL_STEWARD_REGISTRATION";
            return (
              <Card key={connector.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm text-ink">{connector.name}</p>
                    <p className="text-xs text-ink-muted">
                      {connector.jurisdictionScope} · {connector.accessMode.replace(/_/g, " ")}
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 shrink-0 ${
                      isManual
                        ? "bg-trust-verified-bg text-trust-verified-fg"
                        : "bg-brand-turmeric-soft text-ink"
                    }`}
                  >
                    {isManual ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : (
                      <KeyRound className="w-3 h-3" />
                    )}
                    {isManual ? "Manual Workflow Ready" : "Credentials Configured in Env"}
                  </span>
                </div>
                <p className="text-xs text-ink-muted leading-relaxed">
                  {connector.termsAndRestrictions}
                </p>
              </Card>
            );
          })}
        </div>
      </div>

      <h2 className="font-bold text-lg text-ink pt-2">
        Registered Official Sources ({sources.length})
      </h2>

      {loading ? (
        <SkeletonCard />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : sources.length === 0 ? (
        <EmptyState
          title="No sources registered in database"
          body="Register an official government source or import a scheme to track citations and link health."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {sources.map((src) => (
            <Card key={src.id} className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-surface-sand border border-surface-border uppercase">
                    {src.kind} · {src.docRef ?? "Ref"}
                  </span>
                  <h2 className="font-bold text-base text-ink mt-1.5">{src.title}</h2>
                  <p className="text-xs text-ink-muted">{src.publisher}</p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-trust-verified-bg text-trust-verified-fg shrink-0">
                  Link {src.linkHealth}
                </span>
              </div>

              {src.changeDetected && (
                <div className="p-3 rounded-input bg-brand-turmeric-soft/50 border border-brand-turmeric text-xs space-y-1">
                  <p className="font-bold text-[#8C5A00] flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Change Detected ({src.changeDetected.detectedAt}) · {src.changeDetected.triageState}
                  </p>
                  <p className="text-ink">{src.changeDetected.summary}</p>
                </div>
              )}

              <div className="pt-2 border-t border-surface-border flex items-center justify-between text-xs text-ink-muted">
                <span>Checked: {src.lastCheckedAt}</span>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-brand-teal hover:underline"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>{src.url}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
