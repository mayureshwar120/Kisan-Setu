"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Globe2 } from "lucide-react";
import { adminClient } from "@/lib/api/adminClient";
import { useAppStore } from "@/lib/store/useAppStore";
import type { StateCoverageSummary } from "@/types/domain";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  SkeletonCard,
} from "@/components/ui/primitives";

export default function AdminCoveragePage() {
  const pushToast = useAppStore((s) => s.pushToast);
  const [statesCoverage, setStatesCoverage] = useState<StateCoverageSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingCode, setUpdatingCode] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminClient.getCoverage();
      setStatesCoverage(res.states);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch state coverage.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleMarkReviewed = async (code: string, nameEn: string) => {
    if (updatingCode) return;
    setUpdatingCode(code);
    try {
      const res = await adminClient.markStateReviewed(code);
      setStatesCoverage((prev) =>
        prev.map((st) =>
          st.code === code ? { ...st, lastFullReviewDate: res.date } : st
        )
      );
      pushToast({
        title: `Updated review date for ${nameEn}`,
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Could not update state coverage",
        description: err instanceof Error ? err.message : "Backend API unavailable.",
        variant: "error",
      });
    } finally {
      setUpdatingCode(null);
    }
  };

  const filtered = statesCoverage.filter(
    (s) =>
      s.name.en.toLowerCase().includes(search.toLowerCase()) ||
      s.code.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink flex items-center gap-2">
            <Globe2 className="w-6 h-6 text-brand-teal" />
            National & State Coverage Management
          </h1>
          <p className="text-sm text-ink-muted">
            Manage Wave 0–3 rollout counts and record state-level full review dates across all 28 States & 8 UTs.
          </p>
        </div>
        <div className="w-full sm:w-64">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter state..."
          />
        </div>
      </div>

      {loading ? (
        <SkeletonCard />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No coverage records found"
          body="Seed state and coverage snapshots in PostgreSQL or adjust your filter."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-surface-sand border-b border-surface-border text-xs uppercase text-ink-muted">
                  <th className="py-3 px-4 font-bold">State / UT</th>
                  <th className="py-3 px-4 font-bold">Wave</th>
                  <th className="py-3 px-4 font-bold">Status</th>
                  <th className="py-3 px-4 font-bold">Verified / Inventory</th>
                  <th className="py-3 px-4 font-bold">Last Reviewed</th>
                  <th className="py-3 px-4 font-bold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border/70">
                {filtered.map((st) => (
                  <tr key={st.code} className="hover:bg-surface-sand/40">
                    <td className="py-3 px-4 font-bold text-ink">
                      {st.name.en} <span className="text-xs font-normal text-ink-muted">({st.code})</span>
                    </td>
                    <td className="py-3 px-4">Wave {st.wave}</td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      {st.coverageStatus.replace(/_/g, " ")}
                    </td>
                    <td className="py-3 px-4 font-semibold">
                      {st.verifiedCount} / {st.inventoryCount}
                    </td>
                    <td className="py-3 px-4 text-xs text-ink-muted">
                      {st.lastFullReviewDate ?? "Not reviewed"}
                    </td>
                    <td className="py-3 px-4">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={updatingCode === st.code}
                        onClick={() => void handleMarkReviewed(st.code, st.name.en)}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-brand-teal" />
                        <span>
                          {updatingCode === st.code ? "Saving..." : "Mark Reviewed Today"}
                        </span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
