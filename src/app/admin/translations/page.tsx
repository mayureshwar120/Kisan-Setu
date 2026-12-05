"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Clock, Languages } from "lucide-react";
import { adminClient } from "@/lib/api/adminClient";
import { useAppStore } from "@/lib/store/useAppStore";
import type { AdminTranslationsMonitorData } from "@/services/admin/adminService";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  SkeletonCard,
} from "@/components/ui/primitives";

export default function AdminTranslationsAndStalePage() {
  const pushToast = useAppStore((s) => s.pushToast);
  const [data, setData] = useState<AdminTranslationsMonitorData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminClient.getTranslationsMonitor();
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load translations & stale queue."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleReview = async (
    versionId: string,
    lang: "hi" | "mr",
    reviewed: boolean
  ) => {
    const key = `${versionId}-${lang}`;
    if (busyKey) return;
    setBusyKey(key);
    try {
      await adminClient.setTranslationReviewed({ versionId, lang, reviewed });
      await load();
      pushToast({
        title: `${lang.toUpperCase()} translation marked ${reviewed ? "Approved" : "Draft"}`,
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Failed to update translation state",
        description: err instanceof Error ? err.message : "Backend API unavailable.",
        variant: "error",
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold text-ink flex items-center gap-2">
          <Languages className="w-6 h-6 text-brand-teal" />
          Translations Review & Stale-Scheme Monitoring
        </h1>
        <p className="text-sm text-ink-muted">
          Unreviewed Hindi/Marathi copy is marked as draft on farmer screens until signed off by a localization editor.
        </p>
      </div>

      {loading ? (
        <SkeletonCard />
      ) : error || !data ? (
        <ErrorState
          message={error ?? "Unable to load translations monitor."}
          onRetry={() => void load()}
        />
      ) : (
        <>
          <Card className="p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-brand-terracotta" />
              <h2 className="font-bold text-lg text-ink">
                Stale & Expiring Schemes ({data.staleOrExpiring.length})
              </h2>
            </div>

            {data.staleOrExpiring.length === 0 ? (
              <p className="text-sm text-ink-muted">
                No stale or near-expiry scheme versions in database.
              </p>
            ) : (
              <div className="space-y-3">
                {data.staleOrExpiring.map((s) => (
                  <div
                    key={s.schemeId}
                    className="p-4 rounded-input bg-surface-sand/60 border border-surface-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                            s.verificationState === "STALE"
                              ? "bg-brand-terracotta-soft text-brand-terracotta"
                              : "bg-brand-turmeric-soft text-ink"
                          }`}
                        >
                          {s.verificationState}
                        </span>
                        <span className="text-xs text-ink-muted">
                          Expires: {s.expiresAt ?? "N/A"}
                        </span>
                      </div>
                      <p className="font-bold text-ink mt-1">{s.nameEn}</p>
                    </div>
                    <Link
                      href="/admin/review"
                      className="min-h-[40px] px-3.5 rounded-input bg-brand-teal text-white text-xs font-bold inline-flex items-center"
                    >
                      Open in Review Queue
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="p-5 border-b border-surface-border">
              <h2 className="font-bold text-lg text-ink">
                Hindi & Marathi Translation Sign-Off
              </h2>
            </div>
            {data.translations.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No scheme translations in database"
                  body="Import or create scheme versions to review Hindi and Marathi translations."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-surface-sand border-b border-surface-border text-xs uppercase text-ink-muted">
                      <th className="py-3 px-4 font-bold">Scheme</th>
                      <th className="py-3 px-4 font-bold">Hindi (हिन्दी)</th>
                      <th className="py-3 px-4 font-bold">Marathi (मराठी)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-border/70">
                    {data.translations.map((tr) => (
                      <tr key={tr.versionId}>
                        <td className="py-3 px-4 font-bold text-ink">{tr.nameEn}</td>
                        <td className="py-3 px-4">
                          <Button
                            type="button"
                            size="sm"
                            variant={tr.hiReviewState === "APPROVED" ? "secondary" : "outline"}
                            disabled={busyKey === `${tr.versionId}-hi`}
                            onClick={() =>
                              void toggleReview(
                                tr.versionId,
                                "hi",
                                tr.hiReviewState !== "APPROVED"
                              )
                            }
                          >
                            {tr.hiReviewState}
                          </Button>
                        </td>
                        <td className="py-3 px-4">
                          <Button
                            type="button"
                            size="sm"
                            variant={tr.mrReviewState === "APPROVED" ? "secondary" : "outline"}
                            disabled={busyKey === `${tr.versionId}-mr`}
                            onClick={() =>
                              void toggleReview(
                                tr.versionId,
                                "mr",
                                tr.mrReviewState !== "APPROVED"
                              )
                            }
                          >
                            {tr.mrReviewState}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
