"use client";

import React, { useCallback, useEffect, useState } from "react";
import { History, ShieldCheck, Users } from "lucide-react";
import { adminClient } from "@/lib/api/adminClient";
import type { AdminUsersAuditData } from "@/services/admin/adminService";
import { Card, ErrorState, SkeletonCard } from "@/components/ui/primitives";

export default function AdminUsersAndAuditPage() {
  const [data, setData] = useState<AdminUsersAuditData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminClient.getUsersAndAudit();
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load staff users & audit logs."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold text-ink flex items-center gap-2">
          <Users className="w-6 h-6 text-brand-teal" />
          Staff Users, Role Permissions & Audit Log
        </h1>
        <p className="text-sm text-ink-muted">
          Role-based access control for content stewards, reviewers, and national leads.
        </p>
      </div>

      {loading ? (
        <SkeletonCard />
      ) : error || !data ? (
        <ErrorState
          message={error ?? "Unable to load users and audit log."}
          onRetry={() => void load()}
        />
      ) : (
        <>
          <Card className="overflow-hidden">
            <div className="p-4 border-b border-surface-border font-bold text-ink">
              Authorized Staff Accounts ({data.staffUsers.length})
            </div>
            {data.staffUsers.length === 0 ? (
              <p className="p-4 text-sm text-ink-muted">
                No staff user rows found in database.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-surface-sand border-b border-surface-border text-xs uppercase text-ink-muted">
                      <th className="py-3 px-4 font-bold">Staff Member</th>
                      <th className="py-3 px-4 font-bold">Role</th>
                      <th className="py-3 px-4 font-bold">Status</th>
                      <th className="py-3 px-4 font-bold">Last Login</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-border/70">
                    {data.staffUsers.map((u) => (
                      <tr key={u.id}>
                        <td className="py-3 px-4">
                          <p className="font-bold text-ink">{u.name}</p>
                          <p className="text-xs text-ink-muted">{u.email}</p>
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-teal-soft text-brand-teal">
                            {u.role}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-trust-verified-fg">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            {u.isActive ? "Active" : "Disabled"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-ink-muted">
                          {u.lastLoginAt ?? "Never"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="p-4 border-b border-surface-border font-bold text-ink flex items-center gap-2">
              <History className="w-4 h-4 text-brand-teal" />
              Database Sync & Audit Log ({data.auditLogs.length} entries)
            </div>
            {data.auditLogs.length === 0 ? (
              <p className="p-4 text-sm text-ink-muted">
                No sync or audit entries recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-surface-sand border-b border-surface-border text-xs uppercase text-ink-muted">
                      <th className="py-3 px-4 font-bold">Timestamp</th>
                      <th className="py-3 px-4 font-bold">Actor</th>
                      <th className="py-3 px-4 font-bold">Action</th>
                      <th className="py-3 px-4 font-bold">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-border/70">
                    {data.auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 px-4 text-xs text-ink-muted whitespace-nowrap">
                          {log.timestamp}
                        </td>
                        <td className="py-3 px-4 font-semibold text-ink">{log.actor}</td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded bg-surface-sand border border-surface-border text-xs font-bold">
                            {log.action}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-ink-muted">{log.summary}</td>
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
