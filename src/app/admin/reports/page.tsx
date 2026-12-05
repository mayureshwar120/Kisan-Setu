"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertOctagon, CheckCircle2 } from "lucide-react";
import { adminClient } from "@/lib/api/adminClient";
import { useAppStore } from "@/lib/store/useAppStore";
import type { AdminErrorReport } from "@/types/domain";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  SelectNative,
  SkeletonCard,
} from "@/components/ui/primitives";

export default function AdminErrorReportsPage() {
  const pushToast = useAppStore((s) => s.pushToast);
  const [reports, setReports] = useState<AdminErrorReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [statusMap, setStatusMap] = useState<
    Record<string, AdminErrorReport["status"]>
  >({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminClient.listReports();
      setReports(res.reports);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load farmer error reports."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (
    rep: AdminErrorReport,
    status: AdminErrorReport["status"],
    resolutionNotes: string
  ) => {
    if (savingId) return;
    setSavingId(rep.id);
    try {
      const res = await adminClient.updateReport({
        reportId: rep.id,
        status,
        resolutionNotes,
      });
      setReports((prev) =>
        prev.map((r) => (r.id === rep.id ? res.report : r))
      );
      pushToast({
        title: `Report updated to ${status}`,
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Failed to update report",
        description: err instanceof Error ? err.message : "Backend API unavailable.",
        variant: "error",
      });
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-ink flex items-center gap-2">
          <AlertOctagon className="w-6 h-6 text-brand-terracotta" />
          Error & Suspicious Site Reports
        </h1>
        <p className="text-sm text-ink-muted">
          Triage farmer-submitted corrections and suspicious phishing domain reports.
        </p>
      </div>

      {loading ? (
        <SkeletonCard />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : reports.length === 0 ? (
        <EmptyState
          title="No error or phishing reports yet"
          body="Citizen corrections and suspicious URL reports submitted through the public portal will appear here."
        />
      ) : (
        <div className="space-y-4">
          {reports.map((rep) => {
            const currentStatus = statusMap[rep.id] ?? rep.status;
            const currentNote = notesMap[rep.id] ?? rep.resolutionNotes ?? "";

            return (
              <Card key={rep.id} className="p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-terracotta-soft text-brand-terracotta">
                        {rep.category.replace(/_/g, " ")}
                      </span>
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-surface-sand border border-surface-border">
                        {rep.status}
                      </span>
                      {rep.schemeName && (
                        <span className="text-xs font-semibold text-brand-teal">
                          Scheme: {rep.schemeName}
                        </span>
                      )}
                    </div>
                    <p className="font-bold text-ink pt-1">{rep.description}</p>
                    {rep.suspiciousUrl && (
                      <p className="text-xs font-mono text-brand-terracotta">
                        Flagged URL: {rep.suspiciousUrl}
                      </p>
                    )}
                    <p className="text-xs text-ink-muted">
                      Reported by {rep.reportedBy} on {rep.reportedAt}
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-[200px_1fr_auto] items-end pt-3 border-t border-surface-border">
                  <div>
                    <label className="block text-xs font-bold mb-1">Update Status</label>
                    <SelectNative
                      value={currentStatus}
                      onChange={(e) =>
                        setStatusMap((m) => ({
                          ...m,
                          [rep.id]: e.target.value as AdminErrorReport["status"],
                        }))
                      }
                    >
                      <option value="NEW">NEW</option>
                      <option value="TRIAGING">TRIAGING</option>
                      <option value="RESOLVED">RESOLVED</option>
                      <option value="DISMISSED">DISMISSED</option>
                    </SelectNative>
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">Resolution Notes</label>
                    <Input
                      value={currentNote}
                      onChange={(e) =>
                        setNotesMap((m) => ({ ...m, [rep.id]: e.target.value }))
                      }
                      placeholder="Add action taken or verification note..."
                    />
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    disabled={savingId === rep.id}
                    onClick={() => void handleSave(rep, currentStatus, currentNote)}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{savingId === rep.id ? "Saving..." : "Save Triage"}</span>
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
