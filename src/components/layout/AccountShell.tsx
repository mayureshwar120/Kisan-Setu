"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Bell,
  Bookmark,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  User,
} from "lucide-react";
import { PublicShell } from "./PublicShell";
import { useAppStore } from "@/lib/store/useAppStore";
import { Button, Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils/format";

export function AccountShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("account");
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const authLoading = useAppStore((s) => s.authLoading);
  const authUser = useAppStore((s) => s.authUser);
  const authProviders = useAppStore((s) => s.authProviders);
  const backendDatabaseStatus = useAppStore((s) => s.backendDatabaseStatus);
  const wizardProfile = useAppStore((s) => s.wizardProfile);
  const logout = useAppStore((s) => s.logout);
  const pushToast = useAppStore((s) => s.pushToast);

  const navItems = [
    { href: "/me", label: t("dashboard"), icon: LayoutDashboard },
    { href: "/me/profile", label: t("profile"), icon: User },
    { href: "/me/saved", label: t("saved"), icon: Bookmark },
    { href: "/me/applications", label: t("applications"), icon: ClipboardList },
    { href: "/me/reminders", label: t("reminders"), icon: Bell },
    { href: "/me/settings", label: t("settings"), icon: Settings },
  ];

  if (authLoading) {
    return (
      <PublicShell>
        <div className="max-w-3xl mx-auto px-4 py-12">
          <Card className="p-8 animate-pulse h-48" />
        </div>
      </PublicShell>
    );
  }

  if (!isAuthenticated) {
    const authUnavailable =
      backendDatabaseStatus === "NOT_CONFIGURED" ||
      backendDatabaseStatus === "UNAVAILABLE" ||
      authProviders?.databaseConfigured === false ||
      authProviders?.sessionSecretConfigured === false;

    return (
      <PublicShell>
        <div className="max-w-xl mx-auto px-4 py-12">
          <Card className="p-6 sm:p-8 space-y-5">
            <div className="w-12 h-12 rounded-full bg-brand-teal-soft text-brand-teal flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-ink">
                {authUnavailable
                  ? "Farmer Accounts Unavailable (Database Not Configured)"
                  : "Sign in to Your KisanSetu Account"}
              </h1>
              <p className="text-ink-muted mt-1.5">
                {authUnavailable
                  ? "Personal accounts, cloud-synced saved schemes, and application tracking require a connected PostgreSQL database and authentication secret. Browsing schemes, checking eligibility, and document checklists work without login."
                  : "Sign in with Google, Email, or Mobile Number OTP to save schemes, view eligibility history, track applications, and sync across devices. Browsing schemes and checking eligibility are always available without login."}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              {!authUnavailable && (
                <Button
                  variant="primary"
                  className="flex-1"
                  onClick={() =>
                    router.push(`/login?next=${encodeURIComponent(pathname || "/me")}`)
                  }
                >
                  Sign in (Google / Email / Mobile)
                </Button>
              )}
              <Link
                href="/schemes"
                className="min-h-[48px] px-5 py-2.5 rounded-input border border-surface-border bg-surface-white hover:bg-surface-muted text-ink font-medium inline-flex items-center justify-center flex-1"
              >
                Continue as Guest
              </Link>
            </div>
          </Card>
        </div>
      </PublicShell>
    );
  }

  const displayName =
    authUser?.displayName || wizardProfile.name || "KisanSetu Farmer";
  const displayContact =
    authUser?.phoneMasked || authUser?.emailMasked || "Verified Account";

  return (
    <PublicShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
          {/* Account Sidebar / Mobile Strip */}
          <aside className="space-y-4">
            <Card className="p-4 bg-brand-teal text-white border-none">
              <p className="text-xs uppercase tracking-wider text-white/75 font-semibold">
                Farmer Account
              </p>
              <p className="text-lg font-extrabold mt-0.5">{displayName}</p>
              <p className="text-sm text-white/85">{displayContact}</p>
            </Card>

            <nav
              aria-label="Account navigation"
              className="flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/me"
                    ? pathname === "/me"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-2.5 min-h-[48px] px-3.5 py-2 rounded-input text-sm font-semibold whitespace-nowrap transition-colors",
                      active
                        ? "bg-brand-teal text-white"
                        : "bg-surface-white border border-surface-border text-ink hover:bg-surface-muted"
                    )}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              <button
                type="button"
                onClick={async () => {
                  await logout();
                  pushToast({ title: "Signed out safely" });
                  router.push("/");
                }}
                className="flex items-center gap-2.5 min-h-[48px] px-3.5 py-2 rounded-input text-sm font-semibold whitespace-nowrap bg-surface-white border border-surface-border text-brand-terracotta hover:bg-brand-terracotta-soft cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>{t("logout")}</span>
              </button>
            </nav>
          </aside>

          {/* Main Account View */}
          <div className="min-w-0">{children}</div>
        </div>
      </div>
    </PublicShell>
  );
}
