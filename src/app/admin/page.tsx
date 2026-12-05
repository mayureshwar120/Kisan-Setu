"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  ArrowRight,
  CheckSquare,
  Clock,
  FileText,
  Globe2,
  ShieldCheck,
} from "lucide-react";
import { adminClient } from "@/lib/api/adminClient";
import type { AdminDashboardOverview } from "@/services/admin/adminService";
import { Card, ErrorState, SkeletonCard } from "@/components/ui/primitives";

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminClient.getOverview();
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load admin overview from backend API."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        message={error ?? "Unable to load admin overview."}
        onRetry={() => void load()}
      />
    );
  }

  const kpis = [
    { label: "Total Schemes", value: data.kpis.totalSchemes, icon: FileText, color: "text-ink" },
    { label: "Verified", value: data.kpis.verified, icon: ShieldCheck, color: "text-trust-verified-fg" },
    { label: "Under Review", value: data.kpis.underReview, icon: CheckSquare, color: "text-brand-teal" },
    { label: "Draft / Unverified", value: data.kpis.unverified, icon: FileText, color: "text-ink-muted" },
    { label: "Stale (Expired)", value: data.kpis.stale, icon: Clock, color: "text-brand-terracotta" },
    { label: "Open Error Reports", value: data.kpis.openReports, icon: AlertOctagon, color: "text-brand-terracotta" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
            Content Stewardship Dashboard
          </h1>
          <p className="text-sm text-ink-muted">
            Monitor live database scheme verification states, two-person review queue, staleness expiry, and farmer reports.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/imports"
            className="min-h-[44px] px-4 py-2 rounded-input bg-brand-teal text-white text-sm font-semibold inline-flex items-center"
          >
            + Open Official Imports
          </Link>
          <Link
            href="/admin/review"
            className="min-h-[44px] px-4 py-2 rounded-input bg-brand-turmeric text-ink text-sm font-bold inline-flex items-center"
          >
            Open Bulk Review Queue ({data.kpis.underReview + data.kpis.unverified})
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <Card key={k.label} className="p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-ink-muted">{k.label}</span>
                <Icon className={`w-4 h-4 ${k.color}`} />
              </div>
              <p className={`text-2xl font-extrabold ${k.color}`}>{k.value}</p>
            </Card>
          );
        })}
      </div>

      {/* Coverage Overview + Error Reports */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-lg text-ink flex items-center gap-2">
              <Globe2 className="w-5 h-5 text-brand-teal" />
              Wave 1 State Coverage Overview
            </h2>
            <Link href="/admin/coverage" className="text-xs font-bold text-brand-teal hover:underline">
              Manage all 36 →
            </Link>
          </div>
          {data.wave1States.length === 0 ? (
            <p className="text-sm text-ink-muted">No Wave 1 state records found in database.</p>
          ) : (
            <div className="space-y-2.5">
              {data.wave1States.map((st) => (
                <div key={st.code} className="p-3 rounded-input bg-surface-sand/60 border border-surface-border flex items-center justify-between text-sm">
                  <div>
                    <p className="font-bold text-ink">{st.name.en} ({st.code})</p>
                    <p className="text-xs text-ink-muted">
                      Last reviewed: {st.lastFullReviewDate ?? "Not yet reviewed"}
                    </p>
                  </div>
                  <div className="text-right text-xs font-bold">
                    <span className="text-brand-teal">{st.verifiedCount}</span> / {st.inventoryCount} verified
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-lg text-ink flex items-center gap-2">
              <AlertOctagon className="w-5 h-5 text-brand-terracotta" />
              Open Error & Phishing Reports
            </h2>
            <Link href="/admin/reports" className="text-xs font-bold text-brand-teal hover:underline">
              Triage all →
            </Link>
          </div>
          {data.openReports.length === 0 ? (
            <p className="text-sm text-ink-muted">No open farmer or phishing reports.</p>
          ) : (
            <div className="space-y-2.5">
              {data.openReports.slice(0, 4).map((rep) => (
                <div key={rep.id} className="p-3 rounded-input bg-surface-sand/60 border border-surface-border text-sm space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-brand-terracotta-soft text-brand-terracotta">
                      {rep.category.replace(/_/g, " ")}
                    </span>
                    <span className="text-xs text-ink-muted">{rep.reportedAt}</span>
                  </div>
                  <p className="font-semibold text-ink">{rep.description}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Audit Log */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-lg text-ink">Recent Database Sync & Audit Activity</h2>
          <Link href="/admin/users" className="text-xs font-bold text-brand-teal inline-flex items-center gap-1 hover:underline">
            <span>Full Audit Log</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        {data.recentAudit.length === 0 ? (
          <p className="text-sm text-ink-muted">No sync or audit entries recorded yet.</p>
        ) : (
          <div className="divide-y divide-surface-border text-sm">
            {data.recentAudit.map((log) => (
              <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-ink">{log.actor}</span>{" "}
                  <span className="text-xs font-semibold text-brand-teal">({log.action})</span>
                  <span className="text-ink-muted"> — {log.entityName}: {log.summary}</span>
                </div>
                <span className="text-xs text-ink-muted">{log.timestamp}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
