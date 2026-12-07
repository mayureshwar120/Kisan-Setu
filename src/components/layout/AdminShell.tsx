"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertOctagon,
  ArrowLeft,
  CheckSquare,
  DownloadCloud,
  FileText,
  Globe2,
  KeyRound,
  Languages,
  LayoutDashboard,
  Link2,
  Lock,
  LogOut,
  Menu,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { KisanSetuLogo } from "./KisanSetuLogo";
import { useAppStore } from "@/lib/store/useAppStore";
import { adminClient } from "@/lib/api/adminClient";
import { cn } from "@/lib/utils/format";
import { Card } from "@/components/ui/primitives";

const AUTHORIZED_ADMIN_ROLES = new Set([
  "NATIONAL_LEAD",
  "STATE_STEWARD",
  "REVIEWER",
]);

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const authLoading = useAppStore((s) => s.authLoading);
  const authUser = useAppStore((s) => s.authUser);
  const authProviders = useAppStore((s) => s.authProviders);
  const backendDatabaseStatus = useAppStore((s) => s.backendDatabaseStatus);
  const logout = useAppStore((s) => s.logout);
  const pushToast = useAppStore((s) => s.pushToast);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingReviewsCount, setPendingReviewsCount] = useState<number>(0);
  const [openReportsCount, setOpenReportsCount] = useState<number>(0);

  const isAuthorizedStaff = Boolean(
    isAuthenticated &&
      authUser &&
      AUTHORIZED_ADMIN_ROLES.has(authUser.role) &&
      authUser.authMethod === "ADMIN_TOTP"
  );

  useEffect(() => {
    if (!isAuthorizedStaff) return;
    let active = true;
    adminClient
      .getOverview()
      .then((res) => {
        if (!active) return;
        setPendingReviewsCount(res.kpis.underReview + res.kpis.unverified);
        setOpenReportsCount(res.kpis.openReports);
      })
      .catch(() => {
        // Overview errors are rendered cleanly by the active admin page itself
      });
    return () => {
      active = false;
    };
  }, [isAuthorizedStaff, pathname]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F3F5F4] flex items-center justify-center p-6">
        <Card className="p-8 max-w-md w-full animate-pulse h-44" />
      </div>
    );
  }

  if (!isAuthenticated || !authUser) {
    const authUnavailable =
      backendDatabaseStatus === "NOT_CONFIGURED" ||
      backendDatabaseStatus === "UNAVAILABLE" ||
      authProviders?.databaseConfigured === false ||
      authProviders?.sessionSecretConfigured === false;

    return (
      <div className="min-h-screen bg-[#F3F5F4] flex items-center justify-center p-6">
        <Card className="p-6 sm:p-8 max-w-lg w-full space-y-5">
          <div className="w-12 h-12 rounded-full bg-brand-teal-soft text-brand-teal flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-ink">
              {authUnavailable
                ? "Steward Admin Console"
                : "Staff Sign-In Required"}
            </h1>
            <p className="text-sm text-ink-muted mt-1.5">
              {authUnavailable
                ? "Staff stewardship, source verification, and bulk review workflows require an active backend authentication and database connection."
                : "Admin stewardship, source verification, and bulk approval routes are restricted to authorized KisanSetu staff accounts."}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            {!authUnavailable && (
              <Link
                href={`/login?admin=1&next=${encodeURIComponent(pathname || "/admin")}`}
                className="min-h-[48px] px-5 py-2.5 rounded-input bg-brand-teal text-white font-semibold inline-flex items-center justify-center"
              >
                Sign In as Authorized Staff
              </Link>
            )}
            <Link
              href="/"
              className="min-h-[48px] px-5 py-2.5 rounded-input border border-surface-border bg-surface-white text-ink font-medium inline-flex items-center justify-center"
            >
              Back to Citizen Portal
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  if (!AUTHORIZED_ADMIN_ROLES.has(authUser.role)) {
    return (
      <div className="min-h-screen bg-[#F3F5F4] flex items-center justify-center p-6">
        <Card className="p-6 sm:p-8 max-w-lg w-full space-y-5 border-2 border-brand-terracotta">
          <div className="w-12 h-12 rounded-full bg-brand-terracotta-soft text-brand-terracotta flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-ink">
              Access Restricted (403 Forbidden)
            </h1>
            <p className="text-sm text-ink-muted mt-1.5">
              Your account role (<strong>{authUser.role}</strong>) does not have staff stewardship or reviewer permissions.
            </p>
          </div>
          <Link
            href="/"
            className="min-h-[48px] px-5 py-2.5 rounded-input bg-brand-teal text-white font-semibold inline-flex items-center justify-center"
          >
            Return to Public Portal
          </Link>
        </Card>
      </div>
    );
  }

  if (authUser.authMethod !== "ADMIN_TOTP") {
    return (
      <div className="min-h-screen bg-[#F3F5F4] flex items-center justify-center p-6">
        <Card className="p-6 sm:p-8 max-w-lg w-full space-y-5">
          <div className="w-12 h-12 rounded-full bg-brand-teal-soft text-brand-teal flex items-center justify-center">
            <KeyRound className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-ink">
              Google Authenticator Required
            </h1>
            <p className="text-sm text-ink-muted mt-1.5">
              Staff accounts must authenticate using Google Authenticator TOTP before accessing the Admin Console.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <Link
              href={`/login?admin=1&next=${encodeURIComponent(pathname || "/admin")}`}
              className="min-h-[48px] px-5 py-2.5 rounded-input bg-brand-teal text-white font-semibold inline-flex items-center justify-center"
            >
              Verify with Google Authenticator
            </Link>
            <Link
              href="/"
              className="min-h-[48px] px-5 py-2.5 rounded-input border border-surface-border bg-surface-white text-ink font-medium inline-flex items-center justify-center"
            >
              Return to Public Portal
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const navItems = [
    { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
    { href: "/admin/schemes", label: "Scheme Management", icon: FileText },
    {
      href: "/admin/review",
      label: "Bulk Review Queue",
      icon: CheckSquare,
      badge: pendingReviewsCount,
    },
    { href: "/admin/sources", label: "Sources & Link Health", icon: Link2 },
    { href: "/admin/imports", label: "Gov Imports & Sync", icon: DownloadCloud },
    { href: "/admin/coverage", label: "State Coverage", icon: Globe2 },
    {
      href: "/admin/reports",
      label: "Error Reports",
      icon: AlertOctagon,
      badge: openReportsCount,
    },
    { href: "/admin/translations", label: "Translations & Stale", icon: Languages },
    { href: "/admin/users", label: "Users & Audit Log", icon: Users },
  ];

  return (
    <div className="min-h-screen bg-[#F3F5F4] text-ink flex flex-col lg:flex-row">
      {/* Desktop & Mobile Admin Sidebar */}
      <aside
        className={cn(
          "bg-ink text-white w-full lg:w-72 shrink-0 flex flex-col border-r border-white/10",
          "lg:sticky lg:top-0 lg:h-screen"
        )}
      >
        <div className="p-4 border-b border-white/15 flex items-center justify-between">
          <Link href="/admin" className="flex items-center gap-2">
            <KisanSetuLogo inverted />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen((o) => !o)}
            className="lg:hidden p-2 rounded-input bg-white/10"
            aria-label="Toggle admin sidebar"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        <div
          className={cn(
            "flex-1 flex flex-col justify-between p-4 space-y-6 overflow-y-auto",
            !sidebarOpen && "hidden lg:flex"
          )}
        >
          <div className="space-y-4">
            <div className="px-3 py-2.5 rounded-input bg-white/10 border border-white/15 text-xs space-y-1">
              <div className="flex items-center gap-1.5 text-brand-turmeric font-bold uppercase tracking-wider">
                <ShieldCheck className="w-3.5 h-3.5" />
                Authorized Staff Session
              </div>
              <p className="font-semibold text-white">
                {authUser.displayName || authUser.emailMasked || "Staff Account"}
              </p>
              <p className="text-white/75">Role: {authUser.role}</p>
            </div>

            <nav aria-label="Admin navigation" className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/admin"
                    ? pathname === "/admin"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={cn(
                      "flex items-center justify-between min-h-[46px] px-3.5 py-2 rounded-input text-sm font-semibold transition-colors",
                      active
                        ? "bg-brand-teal text-white"
                        : "text-white/80 hover:bg-white/10 hover:text-white"
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badge === "number" && item.badge > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-brand-turmeric text-ink">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="pt-4 border-t border-white/15 space-y-2">
            <button
              type="button"
              onClick={async () => {
                await logout();
                pushToast({ title: "Signed out of Admin Console" });
                router.push("/login");
              }}
              className="w-full flex items-center gap-2 min-h-[44px] px-3 rounded-input bg-brand-terracotta/20 hover:bg-brand-terracotta/30 text-sm font-semibold text-white cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
            <Link
              href="/"
              className="flex items-center gap-2 min-h-[44px] px-3 rounded-input bg-white/10 hover:bg-white/20 text-sm font-semibold text-white"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Public Farmer App</span>
            </Link>
          </div>
        </div>
      </aside>

      {/* Admin Main Content */}
      <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1400px]">
        {children}
      </div>
    </div>
  );
}
