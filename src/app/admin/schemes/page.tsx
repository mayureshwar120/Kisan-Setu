"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { DownloadCloud, ExternalLink, Search } from "lucide-react";
import { adminClient } from "@/lib/api/adminClient";
import type { AdminSchemeSummaryItem } from "@/services/admin/adminService";
import {
  Card,
  EmptyState,
  ErrorState,
  Input,
  SelectNative,
  SkeletonCard,
} from "@/components/ui/primitives";

export default function AdminSchemesListPage() {
  const [items, setItems] = useState<AdminSchemeSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [verifFilter, setVerifFilter] = useState("ALL");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminClient.listSchemes({
        q: search,
        verificationState: verifFilter,
      });
      setItems(res.items);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load schemes from backend API."
      );
    } finally {
      setLoading(false);
    }
  }, [search, verifFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const badgeStyle = (state: string) => {
    switch (state) {
      case "VERIFIED":
        return "bg-trust-verified-bg text-trust-verified-fg";
      case "UNDER_REVIEW":
        return "bg-brand-turmeric-soft text-ink";
      case "STALE":
        return "bg-brand-terracotta-soft text-brand-terracotta";
      default:
        return "bg-surface-muted text-ink-muted";
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Scheme Management</h1>
          <p className="text-sm text-ink-muted">
            Inspect database scheme versions, verification states, citations, and open bulk review.
          </p>
        </div>
        <Link
          href="/admin/imports"
          className="min-h-[44px] px-4 py-2 rounded-input bg-brand-teal text-white text-sm font-semibold inline-flex items-center gap-1.5"
        >
          <DownloadCloud className="w-4 h-4" />
          <span>Import Official Scheme</span>
        </Link>
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by scheme name, slug, or official code..."
            className="pl-10"
          />
        </div>
        <SelectNative
          className="sm:w-56"
          value={verifFilter}
          onChange={(e) => setVerifFilter(e.target.value)}
        >
          <option value="ALL">All Verification States</option>
          <option value="VERIFIED">VERIFIED</option>
          <option value="UNDER_REVIEW">UNDER_REVIEW</option>
          <option value="STALE">STALE</option>
          <option value="UNVERIFIED">UNVERIFIED (Draft)</option>
          <option value="WITHDRAWN">WITHDRAWN</option>
        </SelectNative>
      </Card>

      {loading ? (
        <SkeletonCard />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No schemes found in database"
          body="No schemes matched these filters or the database has not been seeded/imported yet."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-surface-sand border-b border-surface-border text-xs uppercase text-ink-muted">
                  <th className="py-3 px-4 font-bold">Scheme Name</th>
                  <th className="py-3 px-4 font-bold">Level / State</th>
                  <th className="py-3 px-4 font-bold">Status</th>
                  <th className="py-3 px-4 font-bold">Verification</th>
                  <th className="py-3 px-4 font-bold">Author</th>
                  <th className="py-3 px-4 font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border/70">
                {items.map((s) => (
                  <tr key={s.id} className="hover:bg-surface-sand/40">
                    <td className="py-3 px-4">
                      <p className="font-bold text-ink">{s.nameEn}</p>
                      <p className="text-xs text-ink-muted">
                        {s.slug} {s.latestVersionNo ? `· ${s.latestVersionNo}` : ""}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      {s.level} {s.stateCode ? `(${s.stateCode})` : ""}
                    </td>
                    <td className="py-3 px-4 text-xs font-bold">{s.status}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${badgeStyle(
                          s.verificationState
                        )}`}
                      >
                        {s.verificationState}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-ink-muted">{s.createdBy}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <Link
                          href="/admin/review"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-input border border-surface-border bg-surface-white text-xs font-semibold hover:bg-surface-muted"
                        >
                          <span>Review</span>
                        </Link>
                        {s.verificationState === "VERIFIED" && (
                          <Link
                            href={`/schemes/${s.slug}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-input text-xs font-semibold text-brand-teal hover:underline"
                          >
                            <span>View Public</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                      </div>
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
