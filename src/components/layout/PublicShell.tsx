"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Bell,
  BookOpen,
  Bookmark,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Compass,
  HelpCircle,
  Home,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  MapPin,
  Menu,
  PhoneCall,
  Settings,
  ShieldCheck,
  User,
  UserCircle2,
  WifiOff,
  X,
} from "lucide-react";
import { KisanSetuLogo } from "./KisanSetuLogo";
import {
  LanguageSwitcher,
  OfflineIndicator,
  OutdoorModeToggle,
} from "./GlobalControls";
import { useAppStore } from "@/lib/store/useAppStore";
import { DemoModeTopBanner } from "@/components/shared/DemoModeControls";
import { cn } from "@/lib/utils/format";

export function PublicShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const tNav = useTranslations("nav");
  const tGlobal = useTranslations("global");
  const tBrand = useTranslations("brand");
  const tAccount = useTranslations("account");
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const authUser = useAppStore((s) => s.authUser);
  const wizardProfile = useAppStore((s) => s.wizardProfile);
  const logout = useAppStore((s) => s.logout);
  const pushToast = useAppStore((s) => s.pushToast);
  const simulatedOffline = useAppStore((s) => s.simulatedOffline);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    }
    if (profileMenuOpen) {
      document.addEventListener("mousedown", handleOutside);
      return () => document.removeEventListener("mousedown", handleOutside);
    }
  }, [profileMenuOpen]);

  const profileDisplayLabel =
    authUser?.displayName ||
    wizardProfile.name ||
    authUser?.phoneMasked ||
    authUser?.emailMasked ||
    tNav("myAccount");

  const navLinks = [
    { href: "/", label: tNav("home") },
    { href: "/schemes", label: tNav("exploreSchemes") },
    { href: "/check", label: tNav("checkEligibility") },
    { href: "/states", label: tNav("states") },
    { href: "/learn", label: tNav("learn") },
    { href: "/help", label: tNav("help") },
  ];

  const bottomNavItems = [
    { href: "/", label: tNav("home"), icon: Home },
    { href: "/schemes", label: "Schemes", icon: Compass },
    { href: "/check", label: "Check", icon: LayoutGrid },
    { href: "/checklist", label: tNav("checklist"), icon: ClipboardCheck },
    { href: isAuthenticated ? "/me" : "/login", label: isAuthenticated ? "Account" : tNav("login"), icon: UserCircle2 },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-surface-sand text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-brand-turmeric focus:text-ink focus:font-bold focus:rounded-input"
      >
        {tGlobal("skipToContent")}
      </a>

      {/* Top Non-Government Clarity & Accessibility Utility Bar */}
      <div className="bg-brand-teal-dark text-white text-xs sm:text-sm py-1.5 px-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <p className="font-medium text-white/95">
            {tBrand("disclaimer")}
          </p>
          <div className="flex items-center gap-3">
            <a
              href="tel:18001801551"
              className="inline-flex items-center gap-1.5 font-semibold text-brand-turmeric hover:underline"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>{tGlobal("helpline")}</span>
            </a>
          </div>
        </div>
      </div>

      {/* Demonstration Mode / Database Status Banner */}
      <DemoModeTopBanner />

      {/* Offline Banner */}
      {simulatedOffline && (
        <div
          role="status"
          className="bg-brand-terracotta text-white text-sm py-2 px-4 text-center font-semibold flex items-center justify-center gap-2"
        >
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>
            Offline Mode Active — Cached schemes, eligibility wizard, and saved checklists continue to work on this device.
          </span>
        </div>
      )}

      {/* Main Sticky Header */}
      <header className="sticky top-0 z-40 bg-surface-white/95 backdrop-blur border-b border-surface-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-[72px] flex items-center justify-between gap-3">
          <Link href="/" className="shrink-0" aria-label="KisanSetu Home">
            <KisanSetuLogo />
          </Link>

          {/* Desktop Horizontal Navigation */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
            {navLinks.map((link) => {
              const active =
                link.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "min-h-[44px] px-3 py-2 rounded-input text-sm font-semibold inline-flex items-center transition-colors",
                    active
                      ? "bg-brand-teal-soft text-brand-teal"
                      : "text-ink-muted hover:text-ink hover:bg-surface-muted/70"
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Global Tools */}
          <div className="flex items-center gap-2">
            <OfflineIndicator />
            <OutdoorModeToggle />
            <LanguageSwitcher compact />

            {isAuthenticated ? (
              <div className="relative hidden sm:block" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-input bg-brand-teal text-white text-sm font-semibold hover:bg-brand-teal-dark transition-colors cursor-pointer"
                >
                  <UserCircle2 className="w-4 h-4 shrink-0" />
                  <span className="max-w-[140px] truncate">{profileDisplayLabel}</span>
                  <ChevronDown className="w-4 h-4 shrink-0" />
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Profile menu"
                    className="absolute right-0 mt-2 w-60 rounded-card bg-surface-white border border-surface-border shadow-elevated p-2 z-50 space-y-1"
                  >
                    <div className="px-3 py-2 border-b border-surface-border">
                      <p className="text-xs font-bold text-ink truncate">
                        {authUser?.displayName || wizardProfile.name || "Signed-in Farmer"}
                      </p>
                      <p className="text-[11px] text-ink-muted truncate">
                        {authUser?.phoneMasked || authUser?.emailMasked || ""}
                      </p>
                    </div>
                    {[
                      { href: "/me", label: tAccount("dashboard"), icon: LayoutDashboard },
                      { href: "/me/profile", label: tAccount("profile"), icon: User },
                      { href: "/me/saved", label: tAccount("saved"), icon: Bookmark },
                      { href: "/me/applications", label: tAccount("applications"), icon: ClipboardList },
                      { href: "/me/reminders", label: tAccount("reminders"), icon: Bell },
                      { href: "/me/settings", label: tAccount("settings"), icon: Settings },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          role="menuitem"
                          onClick={() => setProfileMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-input text-sm font-semibold text-ink hover:bg-surface-sand"
                        >
                          <Icon className="w-4 h-4 text-brand-teal shrink-0" />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={async () => {
                        setProfileMenuOpen(false);
                        await logout();
                        pushToast({ title: "Signed out safely" });
                        router.push("/");
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-input text-sm font-semibold text-brand-terracotta hover:bg-brand-terracotta-soft cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 shrink-0" />
                      <span>{tAccount("logout")}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                className="hidden sm:inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-input bg-brand-teal text-white text-sm font-semibold hover:bg-brand-teal-dark transition-colors"
              >
                <UserCircle2 className="w-4 h-4" />
                <span>{tNav("login")}</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
              className="lg:hidden min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-input border border-surface-border bg-surface-white text-ink"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Mobile/Tablet Slide-Down Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden border-t border-surface-border bg-surface-white px-4 py-4 space-y-1.5"
          >
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  "flex items-center min-h-[48px] px-4 rounded-input font-semibold text-base",
                  pathname === link.href
                    ? "bg-brand-teal-soft text-brand-teal"
                    : "text-ink hover:bg-surface-muted"
                )}
              >
                {link.label}
              </Link>
            ))}
            <div className="pt-2 border-t border-surface-border grid grid-cols-2 gap-2">
              <Link
                href="/trust"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 min-h-[48px] px-3 rounded-input bg-surface-sand text-sm font-semibold"
              >
                <ShieldCheck className="w-4 h-4 text-brand-teal" />
                {tNav("trust")}
              </Link>
              <Link
                href="/coverage"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 min-h-[48px] px-3 rounded-input bg-surface-sand text-sm font-semibold"
              >
                <MapPin className="w-4 h-4 text-brand-teal" />
                {tNav("coverage")}
              </Link>
              <Link
                href={isAuthenticated ? "/me" : "/login"}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 min-h-[48px] px-3 rounded-input bg-brand-teal text-white text-sm font-semibold"
              >
                <UserCircle2 className="w-4 h-4" />
                {isAuthenticated ? tNav("myAccount") : tNav("login")}
              </Link>
              <Link
                href="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 min-h-[48px] px-3 rounded-input border border-surface-border text-sm font-semibold"
              >
                <BookOpen className="w-4 h-4 text-ink-muted" />
                {tNav("admin")}
              </Link>
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main id="main-content" className="flex-1 pb-24 lg:pb-0">
        {children}
      </main>

      {/* Footer */}
      <footer className="bg-ink text-white mt-16 pb-24 lg:pb-10 pt-12 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto grid gap-8 md:grid-cols-4">
          <div className="space-y-3 md:col-span-1">
            <KisanSetuLogo inverted />
            <p className="text-sm text-white/80 leading-relaxed">
              {tBrand("tagline")}. Clear scheme guidance, honest preliminary checks, and self-tracked progress for Indian farmers.
            </p>
            <p className="text-xs text-brand-turmeric font-semibold">
              {tBrand("disclaimer")}
            </p>
          </div>

          <div>
            <h3 className="font-bold text-base mb-3 text-white">Farmer Journey</h3>
            <ul className="space-y-2 text-sm text-white/80">
              <li><Link href="/schemes" className="hover:text-white hover:underline">Explore Schemes</Link></li>
              <li><Link href="/check" className="hover:text-white hover:underline">Eligibility Wizard</Link></li>
              <li><Link href="/checklist" className="hover:text-white hover:underline">Document Checklist</Link></li>
              <li><Link href="/states" className="hover:text-white hover:underline">States & UTs Directory</Link></li>
              <li><Link href="/learn" className="hover:text-white hover:underline">Learn & Fraud Awareness</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="font-bold text-base mb-3 text-white">Trust & Coverage</h3>
            <ul className="space-y-2 text-sm text-white/80">
              <li><Link href="/trust" className="hover:text-white hover:underline">5 Trust Classes & Verification</Link></li>
              <li><Link href="/coverage" className="hover:text-white hover:underline">National & State Coverage</Link></li>
              <li><Link href="/help" className="hover:text-white hover:underline">Help, Helplines & Report Error</Link></li>
              <li><Link href="/about" className="hover:text-white hover:underline">About KisanSetu</Link></li>
              <li><Link href="/admin" className="hover:text-brand-turmeric text-brand-turmeric/90 hover:underline">Content Steward Console</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="font-bold text-base mb-3 text-white">Policies & Contact</h3>
            <ul className="space-y-2 text-sm text-white/80">
              <li><Link href="/privacy" className="hover:text-white hover:underline">Privacy & DPDP 2023 Rights</Link></li>
              <li><Link href="/terms" className="hover:text-white hover:underline">Terms of Use</Link></li>
              <li><Link href="/accessibility" className="hover:text-white hover:underline">Accessibility (WCAG 2.2 AA)</Link></li>
              <li><Link href="/contact" className="hover:text-white hover:underline">Contact Us</Link></li>
            </ul>
            <div className="mt-4 p-3 rounded-input bg-white/10 text-xs text-white/90">
              <p className="font-semibold flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-brand-turmeric" />
                National Kisan Call Centre
              </p>
              <p className="font-bold text-base mt-0.5 text-brand-turmeric">1800-180-1551</p>
            </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto mt-10 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/65">
          <p>© 2026 KisanSetu Phase 1 Prototype. Not affiliated with any government ministry.</p>
          <p>Languages: English · हिन्दी · मराठी</p>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface-white border-t-2 border-surface-border px-1 py-1 grid grid-cols-5"
      >
        {bottomNavItems.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center min-h-[52px] rounded-input text-[11px] font-semibold px-1",
                active ? "text-brand-teal bg-brand-teal-soft/60" : "text-ink-muted"
              )}
            >
              <Icon className="w-5 h-5 mb-0.5" aria-hidden="true" />
              <span className="truncate max-w-full">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
