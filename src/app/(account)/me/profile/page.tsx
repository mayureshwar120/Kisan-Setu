"use client";

import React from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Lock, Save } from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { useStatesQuery } from "@/lib/api/queries";
import { authClient } from "@/lib/api/authClient";
import type { LocaleCode } from "@/types/domain";
import { Button, Card, Input, SelectNative } from "@/components/ui/primitives";
import { getLocalizedText } from "@/lib/utils/format";

const profileSchema = z.object({
  name: z.string().min(2, "Please enter at least 2 characters"),
  stateCode: z.string().min(2, "Select a state"),
  districtCode: z.string().optional(),
  farmerType: z.string().optional(),
  tenure: z.string().optional(),
  landRange: z.string().optional(),
  socialCategory: z.string().optional(),
  gender: z.string().optional(),
  ageBand: z.string().optional(),
  bankStatus: z.string().optional(),
  incomeBand: z.string().optional(),
  preferredLocale: z.enum(["en", "hi", "mr"]),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const ACTIVITY_OPTIONS = [
  { key: "COTTON_SOYABEAN", label: "Cotton / Soyabean" },
  { key: "FOOD_GRAINS", label: "Wheat / Rice / Millets" },
  { key: "PULSES_OILSEEDS", label: "Pulses & Oilseeds" },
  { key: "HORTICULTURE", label: "Vegetables & Fruits" },
  { key: "DAIRY_LIVESTOCK", label: "Dairy / Goat / Sheep" },
  { key: "FISHERIES_POULTRY", label: "Poultry / Fisheries" },
];

export default function AccountProfilePage() {
  const locale = useAppStore((s) => s.locale);
  const setLocale = useAppStore((s) => s.setLocale);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const { data: statesData } = useStatesQuery();
  const statesCoverage = statesData ?? [];
  const wizardProfile = useAppStore((s) => s.wizardProfile);
  const updateWizardProfile = useAppStore((s) => s.updateWizardProfile);
  const pushToast = useAppStore((s) => s.pushToast);

  const [saving, setSaving] = React.useState(false);
  const [activities, setActivities] = React.useState<string[]>(
    wizardProfile.activities ?? []
  );

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: wizardProfile.name ?? "",
      stateCode: wizardProfile.stateCode ?? "MH",
      districtCode: wizardProfile.districtCode ?? "",
      farmerType: wizardProfile.farmerType ?? "MARGINAL",
      tenure: wizardProfile.tenure ?? "OWNER",
      landRange: wizardProfile.landRange ?? "UP_TO_2_ACRES",
      socialCategory: wizardProfile.socialCategory ?? "PREFER_NOT_TO_SAY",
      gender: wizardProfile.gender ?? "PREFER_NOT_TO_SAY",
      ageBand: wizardProfile.ageBand ?? "41_TO_60",
      bankStatus: wizardProfile.bankStatus ?? "YES_AADHAAR_SEEDED",
      incomeBand: wizardProfile.incomeBand ?? "PREFER_NOT_TO_SAY",
      preferredLocale: locale,
    },
  });

  const watchedState = watch("stateCode");
  const activeState = statesCoverage.find((s) => s.code === watchedState);

  const toggleActivity = (key: string) => {
    setActivities((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const onSubmit = async (values: ProfileFormValues) => {
    if (saving) return;
    setSaving(true);
    const nextProfile = {
      name: values.name,
      stateCode: values.stateCode,
      districtCode: values.districtCode || undefined,
      farmerType: values.farmerType as typeof wizardProfile.farmerType,
      tenure: values.tenure as typeof wizardProfile.tenure,
      landRange: values.landRange as typeof wizardProfile.landRange,
      socialCategory: values.socialCategory as typeof wizardProfile.socialCategory,
      gender: values.gender as typeof wizardProfile.gender,
      ageBand: values.ageBand as typeof wizardProfile.ageBand,
      bankStatus: values.bankStatus as typeof wizardProfile.bankStatus,
      incomeBand: values.incomeBand as typeof wizardProfile.incomeBand,
      activities,
    };

    try {
      if (isAuthenticated) {
        await authClient.savePreferences({
          locale: values.preferredLocale as LocaleCode,
          selectedStateCode: values.stateCode,
          wizardProfile: nextProfile,
        });
      }
      updateWizardProfile(nextProfile);
      setLocale(values.preferredLocale as LocaleCode);
      pushToast({
        title: "Farmer Profile Saved",
        description: "Your eligibility matches and language preference are now updated.",
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Could not save profile to account",
        description: err instanceof Error ? err.message : "Backend unavailable.",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">My Farmer Profile</h1>
        <p className="text-sm text-ink-muted mt-1">
          Used to match schemes and personalize checklists. Optional sensitive fields can be set to &quot;Prefer not to say&quot; anytime.
        </p>
      </div>

      <div className="p-3.5 rounded-input bg-brand-teal-soft/50 border border-brand-teal/20 text-xs sm:text-sm font-semibold text-brand-teal flex items-center gap-2">
        <Lock className="w-4 h-4 shrink-0" />
        <span>Privacy by default: We never ask for or store Aadhaar numbers or bank account numbers.</span>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <Card className="p-6 space-y-5">
          <h2 className="font-bold text-lg text-ink">Basic & Farm Details</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-name" className="block text-sm font-semibold mb-1">
                Farmer Name
              </label>
              <Input id="prof-name" {...register("name")} />
              {errors.name && (
                <p className="text-xs text-brand-terracotta mt-1">{errors.name.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="prof-lang" className="block text-sm font-semibold mb-1">
                Preferred Language
              </label>
              <SelectNative id="prof-lang" {...register("preferredLocale")}>
                <option value="en">English</option>
                <option value="hi">हिन्दी (Hindi)</option>
                <option value="mr">मराठी (Marathi)</option>
              </SelectNative>
            </div>

            <div>
              <label htmlFor="prof-state" className="block text-sm font-semibold mb-1">
                State / Union Territory
              </label>
              <SelectNative id="prof-state" {...register("stateCode")}>
                {statesCoverage.map((st) => (
                  <option key={st.code} value={st.code}>
                    {getLocalizedText(st.name, locale).value}
                  </option>
                ))}
              </SelectNative>
            </div>

            <div>
              <label htmlFor="prof-dist" className="block text-sm font-semibold mb-1">
                District
              </label>
              <SelectNative id="prof-dist" {...register("districtCode")}>
                <option value="">Select District</option>
                {(activeState?.districts ?? []).map((d) => (
                  <option key={d.code} value={d.code}>
                    {getLocalizedText(d.name, locale).value}
                  </option>
                ))}
              </SelectNative>
            </div>

            <div>
              <label htmlFor="prof-ftype" className="block text-sm font-semibold mb-1">
                Farmer Type
              </label>
              <SelectNative id="prof-ftype" {...register("farmerType")}>
                <option value="MARGINAL">Marginal Farmer (&lt; 2.5 acres)</option>
                <option value="SMALL">Small Farmer (2.5–5 acres)</option>
                <option value="MEDIUM_LARGE">Medium / Large Farmer</option>
                <option value="TENANT">Tenant / Sharecropper</option>
                <option value="WOMAN_FARMER">Woman Farmer</option>
                <option value="ALLIED_PRODUCER">Allied (Dairy / Livestock / Fishery)</option>
              </SelectNative>
            </div>

            <div>
              <label htmlFor="prof-tenure" className="block text-sm font-semibold mb-1">
                Land Tenure Type
              </label>
              <SelectNative id="prof-tenure" {...register("tenure")}>
                <option value="OWNER">Owner (Title in my name)</option>
                <option value="JOINT_FAMILY">Joint / Family Land</option>
                <option value="TENANT_SHARECROPPER">Tenant / Sharecropper</option>
                <option value="ALLIED_ONLY">Allied Activity Only (No farmland)</option>
              </SelectNative>
            </div>

            <div>
              <label htmlFor="prof-land" className="block text-sm font-semibold mb-1">
                Land Holding Range
              </label>
              <SelectNative id="prof-land" {...register("landRange")}>
                <option value="LANDLESS">Landless</option>
                <option value="UP_TO_2_ACRES">Up to 2.5 Acres</option>
                <option value="2_TO_5_ACRES">2.5 to 5 Acres</option>
                <option value="5_TO_10_ACRES">5 to 10 Acres</option>
                <option value="ABOVE_10_ACRES">Above 10 Acres</option>
              </SelectNative>
            </div>

            <div>
              <label htmlFor="prof-bank" className="block text-sm font-semibold mb-1">
                Bank Account & Aadhaar DBT Seeding
              </label>
              <SelectNative id="prof-bank" {...register("bankStatus")}>
                <option value="YES_AADHAAR_SEEDED">Yes, Aadhaar DBT Seeded</option>
                <option value="YES_NOT_SEEDED">Yes, bank account (not sure of NPCI seeding)</option>
                <option value="NO">No bank account yet</option>
                <option value="UNSURE">Unsure</option>
              </SelectNative>
            </div>
          </div>

          <div>
            <p className="text-sm font-semibold mb-2">Crops & Agricultural Activities</p>
            <div className="flex flex-wrap gap-2">
              {ACTIVITY_OPTIONS.map((act) => {
                const selected = activities.includes(act.key);
                return (
                  <button
                    key={act.key}
                    type="button"
                    onClick={() => toggleActivity(act.key)}
                    aria-pressed={selected}
                    className={`min-h-[44px] px-3.5 py-1.5 rounded-full border text-xs sm:text-sm font-semibold cursor-pointer ${
                      selected
                        ? "bg-brand-teal text-white border-brand-teal"
                        : "bg-surface-white text-ink border-surface-border"
                    }`}
                  >
                    {act.label}
                  </button>
                );
              })}
            </div>
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h2 className="font-bold text-lg text-ink">
            Optional Demographic Information
          </h2>
          <p className="text-xs text-ink-muted">
            Optional fields only check reserved subsidy slabs (e.g. SC/ST or women-farmer benefits) or income-tax exclusions.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="prof-cat" className="block text-sm font-semibold mb-1">
                Social Category
              </label>
              <SelectNative id="prof-cat" {...register("socialCategory")}>
                <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                <option value="GENERAL">General</option>
                <option value="OBC">OBC</option>
                <option value="SC">SC</option>
                <option value="ST">ST</option>
              </SelectNative>
            </div>
            <div>
              <label htmlFor="prof-gender" className="block text-sm font-semibold mb-1">
                Gender
              </label>
              <SelectNative id="prof-gender" {...register("gender")}>
                <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                <option value="FEMALE">Woman</option>
                <option value="MALE">Man</option>
                <option value="OTHER">Other</option>
              </SelectNative>
            </div>
            <div>
              <label htmlFor="prof-age" className="block text-sm font-semibold mb-1">
                Age Band
              </label>
              <SelectNative id="prof-age" {...register("ageBand")}>
                <option value="18_TO_40">18 to 40</option>
                <option value="41_TO_60">41 to 60</option>
                <option value="ABOVE_60">Above 60</option>
                <option value="UNDER_18">Under 18</option>
              </SelectNative>
            </div>
            <div>
              <label htmlFor="prof-inc" className="block text-sm font-semibold mb-1">
                Annual Income Band
              </label>
              <SelectNative id="prof-inc" {...register("incomeBand")}>
                <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                <option value="BELOW_1L">Below ₹1,00,000</option>
                <option value="1L_TO_2L">₹1L – ₹2L</option>
                <option value="2L_TO_5L">₹2L – ₹5L</option>
                <option value="ABOVE_5L">Above ₹5L / Income tax payer</option>
              </SelectNative>
            </div>
          </div>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" variant="primary" size="lg" disabled={saving}>
            <Save className="w-5 h-5" />
            <span>{saving ? "Saving..." : "Save Profile Changes"}</span>
          </Button>
        </div>
      </form>
    </div>
  );
}
