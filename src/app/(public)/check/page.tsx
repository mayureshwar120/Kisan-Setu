"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as Progress from "@radix-ui/react-progress";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Calendar,
  CheckCircle2,
  Droplets,
  HelpCircle,
  Landmark,
  Lock,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Sprout,
  Tractor,
  User,
  Users,
  Wheat,
} from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { useStatesQuery } from "@/lib/api/queries";
import type {
  AgeBand,
  BankStatus,
  FarmerType,
  GenderOption,
  IncomeBand,
  LandRange,
  SocialCategory,
  TenureType,
} from "@/types/domain";
import { VoiceSearchButton } from "@/components/layout/GlobalControls";
import { DemoModeInlineNotice } from "@/components/shared/DemoModeControls";
import { Button, Card, SelectNative } from "@/components/ui/primitives";
import { cn, getLocalizedText } from "@/lib/utils/format";

const TOTAL_STEPS = 9;

export default function EligibilityWizardPage() {
  const router = useRouter();
  const tWiz = useTranslations("wizard");
  const locale = useAppStore((s) => s.locale);
  const { data: statesData, isError: statesError } = useStatesQuery();
  const statesCoverage = statesData ?? [];
  const demoMode = useAppStore((s) => s.demoMode);
  const setDemoMode = useAppStore((s) => s.setDemoMode);
  const wizardProfile = useAppStore((s) => s.wizardProfile);
  const wizardStep = useAppStore((s) => s.wizardStep);
  const updateWizardProfile = useAppStore((s) => s.updateWizardProfile);
  const setWizardStep = useAppStore((s) => s.setWizardStep);
  const resetWizard = useAppStore((s) => s.resetWizard);
  const pushToast = useAppStore((s) => s.pushToast);

  const step = Math.min(Math.max(wizardStep, 0), TOTAL_STEPS - 1);
  const pct = Math.round(((step + 1) / TOTAL_STEPS) * 100);
  const activeState = statesCoverage.find((s) => s.code === wizardProfile.stateCode);

  const goNext = () => {
    if (step < TOTAL_STEPS - 1) {
      setWizardStep(step + 1);
    } else {
      router.push("/check/results");
    }
  };

  const goBack = () => {
    if (step > 0) setWizardStep(step - 1);
  };

  const handleVoiceMatch = (transcript: string) => {
    const q = transcript.toLowerCase();
    if (q.includes("maharashtra") || q.includes("pune")) {
      updateWizardProfile({ stateCode: "MH", districtCode: "MH-PUN" });
    } else if (q.includes("cotton") || q.includes("kapus") || q.includes("soyabean")) {
      const next = new Set(wizardProfile.activities ?? []);
      next.add("COTTON_SOYABEAN");
      updateWizardProfile({ activities: Array.from(next) });
    } else if (q.includes("dairy") || q.includes("milk") || q.includes("goat")) {
      const next = new Set(wizardProfile.activities ?? []);
      next.add("DAIRY_LIVESTOCK");
      updateWizardProfile({ activities: Array.from(next) });
    } else if (q.includes("tenant") || q.includes("lease")) {
      updateWizardProfile({ tenure: "TENANT_SHARECROPPER", farmerType: "TENANT" });
    }
  };

  const OptionTile = ({
    selected,
    onClick,
    title,
    desc,
    icon: Icon,
  }: {
    selected: boolean;
    onClick: () => void;
    title: string;
    desc?: string;
    icon: React.ElementType;
  }) => (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "w-full min-h-[64px] p-4 rounded-card border-2 text-left flex items-start gap-3.5 transition-all cursor-pointer",
        selected
          ? "border-brand-teal bg-brand-teal-soft/70 shadow-card"
          : "border-surface-border bg-surface-white hover:border-brand-teal/50"
      )}
    >
      <div
        className={cn(
          "w-11 h-11 rounded-input flex items-center justify-center shrink-0",
          selected ? "bg-brand-teal text-white" : "bg-surface-sand text-brand-teal"
        )}
      >
        <Icon className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-bold text-base text-ink">{title}</p>
        {desc && <p className="text-sm text-ink-muted mt-0.5">{desc}</p>}
      </div>
      {selected && <CheckCircle2 className="w-5 h-5 text-brand-teal shrink-0 mt-1" />}
    </button>
  );

  const toggleActivity = (code: string) => {
    const current = wizardProfile.activities ?? [];
    const next = current.includes(code)
      ? current.filter((c) => c !== code)
      : [...current, code];
    updateWizardProfile({ activities: next });
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* Header & Progress */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
              {tWiz("title")}
            </h1>
            <p className="text-sm text-ink-muted mt-0.5">{tWiz("subtitle")}</p>
          </div>
          <VoiceSearchButton onResult={handleVoiceMatch} />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs sm:text-sm font-bold">
            <span className="text-brand-teal">
              {tWiz("stepOf", { current: step + 1, total: TOTAL_STEPS })}
            </span>
            <span className="text-ink-muted flex items-center gap-1">
              <ShieldCheck className="w-4 h-4 text-brand-teal" />
              {tWiz("saveResume")}
            </span>
          </div>
          <Progress.Root
            value={pct}
            className="relative overflow-hidden bg-surface-muted rounded-full w-full h-3"
          >
            <Progress.Indicator
              className="bg-brand-teal h-full transition-all duration-200"
              style={{ width: `${pct}%` }}
            />
          </Progress.Root>
        </div>
      </div>

      {/* Privacy Notice */}
      <DemoModeInlineNotice />
      <div className="p-3.5 rounded-input bg-brand-teal-soft/60 border border-brand-teal/25 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-brand-teal">
        <Lock className="w-4 h-4 shrink-0" />
        <span>{tWiz("privacyPromise")}</span>
      </div>

      {/* ONE QUESTION PER SCREEN CARD */}
      <Card className="p-5 sm:p-8 space-y-6">
        {step === 0 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-brand-teal font-bold text-sm">
              <MapPin className="w-4 h-4" />
              <span>Question 1 · Location</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-ink">
              Which State and District do you farm in?
            </h2>
            <p className="text-sm text-ink-muted">
              Central schemes apply nationwide; state schemes depend on your state or district.
            </p>
            <div className="space-y-4">
              <div>
                <label htmlFor="wiz-state" className="block text-sm font-bold mb-1.5">
                  State / Union Territory
                </label>
                <SelectNative
                  id="wiz-state"
                  value={wizardProfile.stateCode ?? ""}
                  onChange={(e) =>
                    updateWizardProfile({
                      stateCode: e.target.value || undefined,
                      districtCode: undefined,
                    })
                  }
                >
                  <option value="">Select your State / UT...</option>
                  {statesCoverage.map((st) => (
                    <option key={st.code} value={st.code}>
                      {getLocalizedText(st.name, locale).value}
                    </option>
                  ))}
                </SelectNative>
                {statesError && !demoMode && statesCoverage.length === 0 && (
                  <p className="text-xs text-ink-muted mt-1.5">
                    State directory unavailable without PostgreSQL.{" "}
                    <button
                      type="button"
                      onClick={() => setDemoMode(true)}
                      className="font-bold text-brand-teal hover:underline cursor-pointer"
                    >
                      Enable Demonstration Mode
                    </button>{" "}
                    to load all 36 States &amp; UTs.
                  </p>
                )}
              </div>

              {activeState && activeState.districts.length > 0 && (
                <div>
                  <label htmlFor="wiz-district" className="block text-sm font-bold mb-1.5">
                    District (optional)
                  </label>
                  <SelectNative
                    id="wiz-district"
                    value={wizardProfile.districtCode ?? ""}
                    onChange={(e) =>
                      updateWizardProfile({
                        districtCode: e.target.value || undefined,
                      })
                    }
                  >
                    <option value="">Any / Not listed</option>
                    {activeState.districts.map((d) => (
                      <option key={d.code} value={d.code}>
                        {getLocalizedText(d.name, locale).value}
                      </option>
                    ))}
                  </SelectNative>
                </div>
              )}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-brand-teal font-bold text-sm">
              <Users className="w-4 h-4" />
              <span>Question 2 · Farmer Type & Land Tenure</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-ink">
              Whose name is the farmland registered in?
            </h2>
            <p className="text-sm text-ink-muted">
              This helps separate land-title schemes from tenant, women, and allied schemes so you never get false hope.
            </p>
            <div className="grid gap-3">
              {(
                [
                  {
                    tenure: "OWNER" as TenureType,
                    farmerType: "SMALL" as FarmerType,
                    title: "In my own name (Landowner / 7-12 / Khatauni holder)",
                    desc: "Your name appears directly on the revenue land extract",
                    icon: User,
                  },
                  {
                    tenure: "JOINT_FAMILY" as TenureType,
                    farmerType: "MARGINAL" as FarmerType,
                    title: "Joint / Family name (Samayik Khate)",
                    desc: "Land is in father/husband/joint family name",
                    icon: Users,
                  },
                  {
                    tenure: "TENANT_SHARECROPPER" as TenureType,
                    farmerType: "TENANT" as FarmerType,
                    title: "I cultivate land I do not own (Tenant / Sharecropper)",
                    desc: "We will highlight KCC, Crop Insurance & Dairy schemes open to tenants",
                    icon: Sprout,
                  },
                  {
                    tenure: "ALLIED_ONLY" as TenureType,
                    farmerType: "ALLIED_PRODUCER" as FarmerType,
                    title: "Livestock / Dairy / Poultry / Fisheries (No farmland)",
                    desc: "Schemes that do not require agricultural land ownership",
                    icon: Tractor,
                  },
                ]
              ).map((opt) => (
                <OptionTile
                  key={opt.tenure}
                  selected={wizardProfile.tenure === opt.tenure}
                  onClick={() =>
                    updateWizardProfile({
                      tenure: opt.tenure,
                      farmerType: opt.farmerType,
                    })
                  }
                  title={opt.title}
                  desc={opt.desc}
                  icon={opt.icon}
                />
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-brand-teal font-bold text-sm">
              <Wheat className="w-4 h-4" />
              <span>Question 3 · Land Holding Size</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-ink">
              Roughly how much land do you cultivate?
            </h2>
            <p className="text-sm text-ink-muted">
              Small and marginal farmers (up to 5 acres / 2 hectares) often receive higher subsidy slabs (e.g. 80% drip vs 75%).
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  { key: "LANDLESS" as LandRange, title: "Landless / Allied Shed Only", desc: "0 acres farmland" },
                  { key: "UP_TO_2_ACRES" as LandRange, title: "Up to 2.5 Acres (≤ 1 ha)", desc: "Marginal farmer" },
                  { key: "2_TO_5_ACRES" as LandRange, title: "2.5 to 5 Acres (1–2 ha)", desc: "Small farmer" },
                  { key: "5_TO_10_ACRES" as LandRange, title: "5 to 10 Acres (2–4 ha)", desc: "Semi-medium farmer" },
                  { key: "ABOVE_10_ACRES" as LandRange, title: "Above 10 Acres (> 4 ha)", desc: "Medium / Large farmer" },
                ]
              ).map((opt) => (
                <OptionTile
                  key={opt.key}
                  selected={wizardProfile.landRange === opt.key}
                  onClick={() => updateWizardProfile({ landRange: opt.key })}
                  title={opt.title}
                  desc={opt.desc}
                  icon={Wheat}
                />
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-brand-teal font-bold text-sm">
              <Droplets className="w-4 h-4" />
              <span>Question 4 · Crops & Activities (Select all that apply)</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-ink">
              What crops or farm activities do you do?
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { key: "COTTON_SOYABEAN", title: "Cotton / Soyabean", desc: "Kharif cash crops" },
                { key: "FOOD_GRAINS", title: "Wheat / Rice / Jowar / Bajra", desc: "Food grains & millets" },
                { key: "PULSES_OILSEEDS", title: "Tur / Gram / Groundnut", desc: "Pulses & oilseeds" },
                { key: "HORTICULTURE", title: "Vegetables / Fruits / Onion", desc: "Horticulture & floriculture" },
                { key: "DAIRY_LIVESTOCK", title: "Dairy / Goat / Sheep", desc: "Milk & livestock rearing" },
                { key: "FISHERIES_POULTRY", title: "Poultry / Fisheries / Bees", desc: "Allied farm income" },
              ].map((act) => (
                <OptionTile
                  key={act.key}
                  selected={(wizardProfile.activities ?? []).includes(act.key)}
                  onClick={() => toggleActivity(act.key)}
                  title={act.title}
                  desc={act.desc}
                  icon={Sprout}
                />
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-brand-teal font-bold text-sm">
              <HelpCircle className="w-4 h-4" />
              <span>Question 5 · Social Category (Optional)</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-ink">
              Social category (optional — skip if you prefer)
            </h2>
            <p className="text-sm text-ink-muted bg-surface-sand p-3 rounded-input">
              <strong>Why we ask:</strong> Some schemes like PM-KUSUM solar pumps and Farm Mechanization provide higher subsidy percentages (up to 95% or 50%) for SC/ST applicants. Skipping will simply show standard rates.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  { key: "GENERAL" as SocialCategory, title: "General" },
                  { key: "OBC" as SocialCategory, title: "OBC" },
                  { key: "SC" as SocialCategory, title: "Scheduled Caste (SC)" },
                  { key: "ST" as SocialCategory, title: "Scheduled Tribe (ST)" },
                  { key: "PREFER_NOT_TO_SAY" as SocialCategory, title: "Prefer not to say / Skip" },
                ]
              ).map((opt) => (
                <OptionTile
                  key={opt.key}
                  selected={wizardProfile.socialCategory === opt.key}
                  onClick={() => updateWizardProfile({ socialCategory: opt.key })}
                  title={opt.title}
                  icon={Users}
                />
              ))}
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-brand-teal font-bold text-sm">
              <User className="w-4 h-4" />
              <span>Question 6 · Gender (Optional)</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-ink">
              Gender (optional — skip if you prefer)
            </h2>
            <p className="text-sm text-ink-muted bg-surface-sand p-3 rounded-input">
              <strong>Why we ask:</strong> Women farmers and women SHG members get priority quotas and higher subsidy slabs in livestock, mechanization, and horticulture schemes.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  { key: "FEMALE" as GenderOption, title: "Woman Farmer" },
                  { key: "MALE" as GenderOption, title: "Male Farmer" },
                  { key: "OTHER" as GenderOption, title: "Other" },
                  { key: "PREFER_NOT_TO_SAY" as GenderOption, title: "Prefer not to say / Skip" },
                ]
              ).map((opt) => (
                <OptionTile
                  key={opt.key}
                  selected={wizardProfile.gender === opt.key}
                  onClick={() => updateWizardProfile({ gender: opt.key })}
                  title={opt.title}
                  icon={User}
                />
              ))}
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-brand-teal font-bold text-sm">
              <Calendar className="w-4 h-4" />
              <span>Question 7 · Age Band</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-ink">
              What is your age group?
            </h2>
            <p className="text-sm text-ink-muted">
              Credit (KCC) and entrepreneurship schemes require applicants to be 18+.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  { key: "UNDER_18" as AgeBand, title: "Under 18 years" },
                  { key: "18_TO_40" as AgeBand, title: "18 to 40 years" },
                  { key: "41_TO_60" as AgeBand, title: "41 to 60 years" },
                  { key: "ABOVE_60" as AgeBand, title: "Above 60 years" },
                ]
              ).map((opt) => (
                <OptionTile
                  key={opt.key}
                  selected={wizardProfile.ageBand === opt.key}
                  onClick={() => updateWizardProfile({ ageBand: opt.key })}
                  title={opt.title}
                  icon={Calendar}
                />
              ))}
            </div>
          </div>
        )}

        {step === 7 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-brand-teal font-bold text-sm">
              <Landmark className="w-4 h-4" />
              <span>Question 8 · Bank Account Readiness</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-ink">
              Do you have an Aadhaar-seeded (DBT) bank account?
            </h2>
            <p className="text-sm text-ink-muted bg-brand-teal-soft/50 p-3 rounded-input font-medium">
              We NEVER ask for your bank account number or Aadhaar number — only whether you have one ready for DBT transfers.
            </p>
            <div className="grid gap-3">
              {(
                [
                  {
                    key: "YES_AADHAAR_SEEDED" as BankStatus,
                    title: "Yes, bank account with Aadhaar DBT seeding active",
                    desc: "Ready for direct transfers",
                  },
                  {
                    key: "YES_NOT_SEEDED" as BankStatus,
                    title: "Yes, I have a bank account (not sure if Aadhaar DBT is seeded)",
                    desc: "We will flag NPCI seeding in your document checklist",
                  },
                  {
                    key: "NO" as BankStatus,
                    title: "No active bank account yet",
                    desc: "We will show you how to open a zero-balance account first",
                  },
                  {
                    key: "UNSURE" as BankStatus,
                    title: "I don't know",
                    desc: "Skip and check later",
                  },
                ]
              ).map((opt) => (
                <OptionTile
                  key={opt.key}
                  selected={wizardProfile.bankStatus === opt.key}
                  onClick={() => updateWizardProfile({ bankStatus: opt.key })}
                  title={opt.title}
                  desc={opt.desc}
                  icon={Landmark}
                />
              ))}
            </div>
          </div>
        )}

        {step === 8 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-brand-teal font-bold text-sm">
              <Banknote className="w-4 h-4" />
              <span>Question 9 · Annual Household Income (Optional)</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-ink">
              Approximate annual family income (optional)
            </h2>
            <p className="text-sm text-ink-muted bg-surface-sand p-3 rounded-input">
              <strong>Why we ask:</strong> Income-tax payers are excluded from PM-KISAN and Namo Shetkari. Skipping leaves income checks as &quot;May be eligible&quot;.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  { key: "BELOW_1L" as IncomeBand, title: "Below ₹1,00,000 / year" },
                  { key: "1L_TO_2L" as IncomeBand, title: "₹1,00,000 to ₹2,00,000" },
                  { key: "2L_TO_5L" as IncomeBand, title: "₹2,00,000 to ₹5,00,000" },
                  { key: "ABOVE_5L" as IncomeBand, title: "Above ₹5,00,000 / Income Tax payer" },
                  { key: "PREFER_NOT_TO_SAY" as IncomeBand, title: "Prefer not to say / Skip" },
                ]
              ).map((opt) => (
                <OptionTile
                  key={opt.key}
                  selected={wizardProfile.incomeBand === opt.key}
                  onClick={() => updateWizardProfile({ incomeBand: opt.key })}
                  title={opt.title}
                  icon={Banknote}
                />
              ))}
            </div>
          </div>
        )}

        {/* Wizard Navigation Footer */}
        <div className="pt-4 border-t border-surface-border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={step === 0}
              onClick={goBack}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{tWiz("back")}</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                goNext();
              }}
            >
              {tWiz("idk")}
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => router.push("/check/results")}
            >
              {tWiz("seeResults")}
            </Button>

            <Button type="button" variant="primary" onClick={goNext}>
              <span>{step === TOTAL_STEPS - 1 ? tWiz("seeResults") : tWiz("continue")}</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </Card>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => {
            resetWizard();
            pushToast({ title: "Wizard answers cleared" });
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Start fresh (reset answers)</span>
        </button>
      </div>
    </div>
  );
}
