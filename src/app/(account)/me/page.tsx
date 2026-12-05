"use client";

import React from "react";
import Link from "next/link";
import * as Progress from "@radix-ui/react-progress";
import {
  ArrowRight,
  Bell,
  Bookmark,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Compass,
  Gauge,
  User,
} from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { useEligibilityQuery, useSchemesQuery } from "@/lib/api/queries";
import { formatDateShort, getLocalizedText } from "@/lib/utils/format";
import { TrustBadge } from "@/components/trust/TrustComponents";
import { Card } from "@/components/ui/primitives";

export default function AccountDashboardPage() {
  const locale = useAppStore((s) => s.locale);
  const authUser = useAppStore((s) => s.authUser);
  const wizardProfile = useAppStore((s) => s.wizardProfile);
  const savedSchemeIds = useAppStore((s) => s.savedSchemeIds);
  const applications = useAppStore((s) => s.applications);
  const reminders = useAppStore((s) => s.reminders);
  const recentlyViewed = useAppStore((s) => s.recentlyViewed);
  const eligibilityHistory = useAppStore((s) => s.eligibilityHistory);

  const { data: eligibilityResults } = useEligibilityQuery(wizardProfile);
  const { data: schemesData } = useSchemesQuery({
    verification: "VERIFIED_ONLY",
    limit: 50,
  });

  const profileFields = [
    wizardProfile.name,
    wizardProfile.stateCode,
    wizardProfile.districtCode,
    wizardProfile.farmerType,
    wizardProfile.tenure,
    wizardProfile.landRange,
    wizardProfile.activities?.length ? "yes" : undefined,
    wizardProfile.ageBand,
    wizardProfile.bankStatus,
  ];
  const filledCount = profileFields.filter(Boolean).length;
  const profileCompletionPct = Math.round((filledCount / profileFields.length) * 100);

  const schemes = schemesData?.items ?? [];
  const savedSchemes = schemes.filter((s) => savedSchemeIds.includes(s.id));
  const savedCountDisplay = Math.max(savedSchemeIds.length, savedSchemes.length);
  const likelyCount =
    eligibilityResults?.filter((r) => r.outcome === "LIKELY" || r.outcome === "MAYBE")
      .length ?? 0;
  const upcomingReminders = reminders.filter((r) => !r.completed).slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Welcome & Profile Completion */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
              Namaste, {authUser?.displayName || wizardProfile.name || "Farmer"}
            </h1>
            <p className="text-sm text-ink-muted mt-0.5">
              Your synced workspace for saved schemes, eligibility history, recently viewed schemes, and self-tracked applications.
            </p>
          </div>
          <Link
            href="/me/profile"
            className="min-h-[44px] px-4 py-2 rounded-input border border-surface-border bg-surface-sand text-sm font-semibold inline-flex items-center gap-2 shrink-0"
          >
            <User className="w-4 h-4 text-brand-teal" />
            <span>Edit Profile</span>
          </Link>
        </div>

        <div className="space-y-1.5 pt-2">
          <div className="flex items-center justify-between text-xs sm:text-sm font-bold">
            <span>Profile Completion</span>
            <span className="text-brand-teal">{profileCompletionPct}%</span>
          </div>
          <Progress.Root
            value={profileCompletionPct}
            className="relative overflow-hidden bg-surface-muted rounded-full w-full h-3"
          >
            <Progress.Indicator
              className="bg-brand-teal h-full transition-all"
              style={{ width: `${profileCompletionPct}%` }}
            />
          </Progress.Root>
        </div>
      </Card>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/me/saved">
          <Card className="p-4 hover:border-brand-teal transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-ink-muted">Saved Schemes</span>
              <Bookmark className="w-4 h-4 text-brand-teal" />
            </div>
            <p className="text-2xl font-extrabold text-ink mt-1">{savedCountDisplay}</p>
            <p className="text-xs text-brand-teal font-semibold mt-1">View saved →</p>
          </Card>
        </Link>

        <Link href="/check/results">
          <Card className="p-4 hover:border-brand-teal transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-ink-muted">Preliminary Matches</span>
              <Gauge className="w-4 h-4 text-trust-preliminary-fg" />
            </div>
            <p className="text-2xl font-extrabold text-ink mt-1">{likelyCount}</p>
            <p className="text-xs text-brand-teal font-semibold mt-1">See results →</p>
          </Card>
        </Link>

        <Link href="/me/applications">
          <Card className="p-4 hover:border-brand-teal transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-ink-muted">Tracked Applications</span>
              <ClipboardList className="w-4 h-4 text-brand-teal" />
            </div>
            <p className="text-2xl font-extrabold text-ink mt-1">{applications.length}</p>
            <p className="text-xs text-ink-muted mt-1">Self-reported board</p>
          </Card>
        </Link>

        <Link href="/me/reminders">
          <Card className="p-4 hover:border-brand-teal transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-ink-muted">Pending Reminders</span>
              <Bell className="w-4 h-4 text-brand-terracotta" />
            </div>
            <p className="text-2xl font-extrabold text-ink mt-1">
              {reminders.filter((r) => !r.completed).length}
            </p>
            <p className="text-xs text-brand-teal font-semibold mt-1">Manage reminders →</p>
          </Card>
        </Link>
      </div>

      {/* Quick Actions & Recommended Next Steps */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5 space-y-4">
          <h2 className="text-lg font-extrabold text-ink">Recommended Next Steps</h2>
          <div className="space-y-2.5">
            <Link
              href="/checklist"
              className="p-3.5 rounded-input bg-surface-sand border border-surface-border flex items-center justify-between hover:border-brand-teal"
            >
              <div className="flex items-center gap-3">
                <ClipboardCheck className="w-5 h-5 text-brand-teal shrink-0" />
                <div>
                  <p className="font-bold text-sm text-ink">Complete your combined document checklist</p>
                  <p className="text-xs text-ink-muted">Verify 7/12 Extract & Bank NPCI seeding</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-brand-teal shrink-0" />
            </Link>

            <Link
              href="/check"
              className="p-3.5 rounded-input bg-surface-sand border border-surface-border flex items-center justify-between hover:border-brand-teal"
            >
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-brand-teal shrink-0" />
                <div>
                  <p className="font-bold text-sm text-ink">Re-run eligibility check for new Rabi crops</p>
                  <p className="text-xs text-ink-muted">Takes under 2 minutes offline or online</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-brand-teal shrink-0" />
            </Link>

            <Link
              href="/schemes"
              className="p-3.5 rounded-input bg-surface-sand border border-surface-border flex items-center justify-between hover:border-brand-teal"
            >
              <div className="flex items-center gap-3">
                <Compass className="w-5 h-5 text-brand-teal shrink-0" />
                <div>
                  <p className="font-bold text-sm text-ink">Explore verified state & central schemes</p>
                  <p className="text-xs text-ink-muted">Check deadlines closing in December</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-brand-teal shrink-0" />
            </Link>
          </div>
        </Card>

        {/* Upcoming Reminders & Applications Preview */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-ink">Upcoming Reminders</h2>
            <Link href="/me/reminders" className="text-xs font-bold text-brand-teal hover:underline">
              View all →
            </Link>
          </div>

          {upcomingReminders.length > 0 ? (
            <ul className="space-y-2.5">
              {upcomingReminders.map((rem) => (
                <li
                  key={rem.id}
                  className="p-3 rounded-input bg-surface-sand/60 border border-surface-border flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-bold text-sm text-ink">{rem.title}</p>
                    <p className="text-xs text-ink-muted">
                      Due {formatDateShort(rem.dueDate, locale)} · {rem.channel}
                    </p>
                  </div>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-brand-turmeric-soft text-ink shrink-0">
                    {rem.type}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">No pending reminders.</p>
          )}

          <div className="pt-2 border-t border-surface-border space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-ink">Recent Application Progress</h3>
              <TrustBadge trustClass="SELF_REPORTED" />
            </div>
            {applications.slice(0, 2).map((app) => (
              <Link
                key={app.id}
                href={`/me/applications/${app.id}`}
                className="block p-3 rounded-input border border-surface-border hover:border-brand-teal text-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-ink truncate">
                    {getLocalizedText(app.schemeName, locale).value}
                  </span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-trust-self-bg text-trust-self-fg shrink-0">
                    {app.stage.replace("_", " ")}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </Card>
      </div>

      {/* Recently Viewed Schemes & Eligibility Check History */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-ink">Recently Viewed Schemes</h2>
            <Link href="/schemes" className="text-xs font-bold text-brand-teal hover:underline">
              Explore more →
            </Link>
          </div>
          {recentlyViewed.length > 0 ? (
            <ul className="space-y-2.5">
              {recentlyViewed.slice(0, 5).map((item) => (
                <li key={item.schemeId}>
                  <Link
                    href={`/schemes/${item.schemeSlug}`}
                    className="p-3 rounded-input bg-surface-sand/60 border border-surface-border flex items-center justify-between gap-2 hover:border-brand-teal"
                  >
                    <span className="font-bold text-sm text-ink truncate">
                      {getLocalizedText(item.schemeName, locale).value}
                    </span>
                    <span className="text-xs text-ink-subtle shrink-0">
                      {formatDateShort(item.viewedAt.slice(0, 10), locale)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">
              Schemes you view while signed in will appear here across devices.
            </p>
          )}
        </Card>

        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-ink">Eligibility Check History</h2>
            <Link href="/check" className="text-xs font-bold text-brand-teal hover:underline">
              Run new check →
            </Link>
          </div>
          {eligibilityHistory.length > 0 ? (
            <ul className="space-y-2.5">
              {eligibilityHistory.slice(0, 5).map((h) => (
                <li
                  key={h.id}
                  className="p-3 rounded-input bg-surface-sand/60 border border-surface-border space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-brand-teal">
                      {h.profileSnapshot.stateCode || "All India"} · Ruleset {h.rulesetVersion}
                    </span>
                    <span className="text-ink-subtle">
                      {formatDateShort(h.createdAt.slice(0, 10), locale)}
                    </span>
                  </div>
                  <p className="text-xs text-ink-muted">
                    Likely: <strong>{h.summaryCounts.LIKELY ?? 0}</strong> · Maybe:{" "}
                    <strong>{h.summaryCounts.MAYBE ?? 0}</strong> · Almost:{" "}
                    <strong>{h.summaryCounts.ALMOST ?? 0}</strong>
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">
              Save an eligibility check from the results page to compare your checks over time.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
