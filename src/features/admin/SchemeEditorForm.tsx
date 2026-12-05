"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import * as Tabs from "@radix-ui/react-tabs";
import {
  CheckCircle2,
  Play,
  Plus,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import type {
  ApplicationStep,
  BenefitType,
  EligibilityRule,
  FarmerWizardProfile,
  Scheme,
  SchemeLevel,
  SchemeStatus,
  SectorSlug,
} from "@/types/domain";
import { useAppStore } from "@/lib/store/useAppStore";
import { DOCUMENT_TYPES } from "@/lib/mock-data/documents";
import { evaluateSchemeForProfile } from "@/features/eligibility/rule-runner";
import { Button, Card, Input, SelectNative } from "@/components/ui/primitives";

const TEST_PROFILES: { label: string; profile: FarmerWizardProfile }[] = [
  {
    label: "Ramesh (MH, Owner, 2 ac, Cotton)",
    profile: {
      stateCode: "MH",
      tenure: "OWNER",
      landRange: "UP_TO_2_ACRES",
      activities: ["COTTON_SOYABEAN"],
      ageBand: "41_TO_60",
      bankStatus: "YES_AADHAAR_SEEDED",
      incomeBand: "BELOW_1L",
    },
  },
  {
    label: "Imran (MH, Tenant, Food Grains)",
    profile: {
      stateCode: "MH",
      tenure: "TENANT_SHARECROPPER",
      landRange: "2_TO_5_ACRES",
      activities: ["FOOD_GRAINS"],
      ageBand: "18_TO_40",
      bankStatus: "YES_NOT_SEEDED",
    },
  },
  {
    label: "Sunita (MH, Joint Land, Dairy/Horticulture)",
    profile: {
      stateCode: "MH",
      tenure: "JOINT_FAMILY",
      landRange: "UP_TO_2_ACRES",
      activities: ["DAIRY_LIVESTOCK", "HORTICULTURE"],
      gender: "FEMALE",
      ageBand: "18_TO_40",
      bankStatus: "YES_AADHAAR_SEEDED",
    },
  },
];

export function SchemeEditorForm({ initialScheme }: { initialScheme?: Scheme }) {
  const router = useRouter();
  const statesCoverage = useAppStore((s) => s.statesCoverage);
  const saveSchemeAdmin = useAppStore((s) => s.saveSchemeAdmin);
  const pushToast = useAppStore((s) => s.pushToast);

  const [scheme, setScheme] = useState<Scheme>(() =>
    initialScheme ?? {
      id: `sch-${Date.now()}`,
      slug: "",
      officialCode: "",
      name: { en: "", hi: "", mr: "" },
      shortBenefit: { en: "", hi: "", mr: "" },
      summary30Sec: { en: "", hi: "", mr: "" },
      whoIsItFor: { en: "", hi: "", mr: "" },
      level: "STATE",
      stateCode: "MH",
      department: {
        en: "Department of Agriculture, Government of Maharashtra",
        hi: "कृषि विभाग, महाराष्ट्र शासन",
        mr: "कृषी विभाग, महाराष्ट्र शासन",
      },
      sectors: ["income-support"],
      benefitType: "SUBSIDY",
      targetFarmerTypes: ["MARGINAL", "SMALL"],
      status: "OPEN",
      deadline: "2027-01-31",
      maxBenefitInr: 25000,
      officialPortalUrl: "https://mahadbt.maharashtra.gov.in",
      officialDomain: "mahadbt.maharashtra.gov.in",
      createdBy: "Asha Kulkarni (State Steward)",
      trust: {
        class: "VERIFIED",
        verificationState: "UNVERIFIED",
        sources: [
          {
            id: `src-${Date.now()}`,
            title: "Official Scheme Guideline / GR",
            publisher: "Department of Agriculture",
            kind: "GUIDELINE",
            url: "https://mahadbt.maharashtra.gov.in",
            docRef: "GR-2026-NEW",
            retrievedAt: new Date().toISOString().slice(0, 10),
          },
        ],
      },
      rules: [
        {
          id: `r-${Date.now()}`,
          field: "stateCode",
          operator: "EQ",
          value: ["MH"],
          severity: "HARD",
          label: {
            en: "Applicant must farm in Maharashtra",
            hi: "महाराष्ट्र में खेती आवश्यक",
            mr: "महाराष्ट्रातील शेतकरी असणे आवश्यक",
          },
          citationId: "src-1",
        },
      ],
      benefitsBreakdown: [
        { en: "50% capital subsidy up to ₹25,000", hi: "50% अनुदान ₹25,000 तक", mr: "₹२५,००० पर्यंत ५०% अनुदान" },
      ],
      documents: [
        {
          documentId: "doc-land-712",
          requirement: "REQUIRED",
          whyRequired: { en: "Land proof", hi: "भूमि प्रमाण", mr: "जमीन पुरावा" },
        },
      ],
      applicationSteps: [
        {
          position: 1,
          track: "ONLINE",
          title: { en: "Apply on official portal", hi: "आधिकारिक पोर्टल पर आवेदन करें", mr: "अधिकृत पोर्टलवर अर्ज करा" },
          description: { en: "Fill application form and upload documents.", hi: "फॉर्म भरें और दस्तावेज़ अपलोड करें।", mr: "अर्ज भरून कागदपत्रे अपलोड करा." },
        },
      ],
      faqs: [],
      versions: [],
      tags: [],
    }
  );

  const [testRunResults, setTestRunResults] = useState<
    { label: string; outcome: string }[]
  >([]);

  const handleSave = (submitForReview: boolean) => {
    if (!scheme.name.en.trim()) {
      pushToast({ title: "Scheme English title is required", variant: "error" });
      return;
    }
    const slug =
      scheme.slug.trim() ||
      scheme.name.en
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    const payload: Scheme = { ...scheme, slug };
    saveSchemeAdmin(payload, submitForReview);
    pushToast({
      title: submitForReview
        ? "Submitted to Review Queue (Two-Person Rule)"
        : "Scheme saved as Draft",
      variant: "success",
    });
    router.push(submitForReview ? "/admin/review" : "/admin/schemes");
  };

  const addRule = () => {
    const newRule: EligibilityRule = {
      id: `r-${Date.now()}`,
      field: "tenure",
      operator: "IN",
      value: ["OWNER", "JOINT_FAMILY"],
      severity: "HARD",
      label: {
        en: "Must hold cultivable land record",
        hi: "भूमि अभिलेख आवश्यक",
        mr: "७/१२ जमीन उतारा आवश्यक",
      },
      citationId: scheme.trust.sources[0]?.id ?? "src-1",
    };
    setScheme((s) => ({ ...s, rules: [...s.rules, newRule] }));
  };

  const runTestCases = () => {
    const res = TEST_PROFILES.map((tp) => ({
      label: tp.label,
      outcome: evaluateSchemeForProfile(scheme, tp.profile).outcome,
    }));
    setTestRunResults(res);
  };

  const addStep = (track: "ONLINE" | "OFFLINE") => {
    const count = scheme.applicationSteps.filter((st) => st.track === track).length;
    const step: ApplicationStep = {
      position: count + 1,
      track,
      title: { en: "New step", hi: "नया चरण", mr: "नवीन पायरी" },
      description: { en: "Describe action...", hi: "विवरण लिखें...", mr: "तपशील लिहा..." },
    };
    setScheme((s) => ({
      ...s,
      applicationSteps: [...s.applicationSteps, step],
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">
            {initialScheme ? `Edit: ${scheme.name.en}` : "Create New Scheme Draft"}
          </h1>
          <p className="text-xs text-ink-muted">
            Current state: <strong>{scheme.trust.verificationState}</strong> · Every record requires at least one official citation before approval.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => handleSave(false)}>
            <Save className="w-4 h-4" />
            <span>Save Draft</span>
          </Button>
          <Button type="button" variant="primary" onClick={() => handleSave(true)}>
            <Send className="w-4 h-4" />
            <span>Submit for Review</span>
          </Button>
        </div>
      </div>

      <Tabs.Root defaultValue="basic" className="space-y-5">
        <Tabs.List className="flex flex-wrap gap-1.5 border-b border-surface-border pb-2">
          {[
            { id: "basic", label: "1. Basic & Geography" },
            { id: "benefits", label: "2. Benefits" },
            { id: "rules", label: "3. Eligibility Rules & Test Cases" },
            { id: "docs", label: "4. Documents" },
            { id: "steps", label: "5. Apply Steps & FAQs" },
            { id: "sources", label: "6. Sources" },
            { id: "translations", label: "7. Translations (HI/MR)" },
          ].map((t) => (
            <Tabs.Trigger
              key={t.id}
              value={t.id}
              className="min-h-[42px] px-3.5 py-1.5 rounded-input text-xs sm:text-sm font-bold bg-surface-white border border-surface-border data-[state=active]:bg-brand-teal data-[state=active]:text-white cursor-pointer"
            >
              {t.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        {/* BASIC INFO */}
        <Tabs.Content value="basic">
          <Card className="p-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-sm font-bold mb-1">Scheme Name (English)</label>
                <Input
                  value={scheme.name.en}
                  onChange={(e) =>
                    setScheme((s) => ({ ...s, name: { ...s.name, en: e.target.value } }))
                  }
                  placeholder="e.g. Maharashtra Onion Storage Structure Subsidy"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-bold mb-1">Short Benefit Summary (English)</label>
                <Input
                  value={scheme.shortBenefit.en}
                  onChange={(e) =>
                    setScheme((s) => ({
                      ...s,
                      shortBenefit: { ...s.shortBenefit, en: e.target.value },
                    }))
                  }
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-bold mb-1">30-Second Plain Summary</label>
                <textarea
                  rows={3}
                  value={scheme.summary30Sec.en}
                  onChange={(e) =>
                    setScheme((s) => ({
                      ...s,
                      summary30Sec: { ...s.summary30Sec, en: e.target.value },
                    }))
                  }
                  className="w-full p-3 rounded-input border border-surface-border text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-bold mb-1">Level</label>
                <SelectNative
                  value={scheme.level}
                  onChange={(e) =>
                    setScheme((s) => ({ ...s, level: e.target.value as SchemeLevel }))
                  }
                >
                  <option value="CENTRAL">Central</option>
                  <option value="STATE">State</option>
                  <option value="DISTRICT">District</option>
                </SelectNative>
              </div>
              <div>
                <label className="block text-sm font-bold mb-1">State (if State/District)</label>
                <SelectNative
                  value={scheme.stateCode ?? "MH"}
                  onChange={(e) =>
                    setScheme((s) => ({ ...s, stateCode: e.target.value }))
                  }
                >
                  {statesCoverage.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.name.en}
                    </option>
                  ))}
                </SelectNative>
              </div>
              <div>
                <label className="block text-sm font-bold mb-1">Primary Sector</label>
                <SelectNative
                  value={scheme.sectors[0]}
                  onChange={(e) =>
                    setScheme((s) => ({ ...s, sectors: [e.target.value as SectorSlug] }))
                  }
                >
                  <option value="income-support">Income Support</option>
                  <option value="crop-insurance">Crop Insurance</option>
                  <option value="irrigation">Irrigation</option>
                  <option value="horticulture">Horticulture</option>
                  <option value="mechanization">Mechanization</option>
                  <option value="animal-husbandry">Animal Husbandry</option>
                </SelectNative>
              </div>
              <div>
                <label className="block text-sm font-bold mb-1">Application Status</label>
                <SelectNative
                  value={scheme.status}
                  onChange={(e) =>
                    setScheme((s) => ({ ...s, status: e.target.value as SchemeStatus }))
                  }
                >
                  <option value="OPEN">OPEN</option>
                  <option value="ONGOING">ONGOING</option>
                  <option value="UPCOMING">UPCOMING</option>
                  <option value="CLOSED">CLOSED</option>
                </SelectNative>
              </div>
              <div>
                <label className="block text-sm font-bold mb-1">Official Portal URL</label>
                <Input
                  value={scheme.officialPortalUrl}
                  onChange={(e) =>
                    setScheme((s) => ({ ...s, officialPortalUrl: e.target.value }))
                  }
                />
              </div>
              <div>
                <label className="block text-sm font-bold mb-1">Deadline (optional)</label>
                <Input
                  type="date"
                  value={scheme.deadline ?? ""}
                  onChange={(e) =>
                    setScheme((s) => ({ ...s, deadline: e.target.value || undefined }))
                  }
                />
              </div>
            </div>
          </Card>
        </Tabs.Content>

        {/* BENEFITS */}
        <Tabs.Content value="benefits">
          <Card className="p-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-bold mb-1">Benefit Type</label>
                <SelectNative
                  value={scheme.benefitType}
                  onChange={(e) =>
                    setScheme((s) => ({ ...s, benefitType: e.target.value as BenefitType }))
                  }
                >
                  <option value="DIRECT_CASH">Direct Cash</option>
                  <option value="SUBSIDY">Capital / Equipment Subsidy</option>
                  <option value="INSURANCE">Insurance</option>
                  <option value="CREDIT_SUBVENTION">Credit Interest Subvention</option>
                  <option value="INPUT_SUPPORT">Input Support</option>
                </SelectNative>
              </div>
              <div>
                <label className="block text-sm font-bold mb-1">Max Benefit Ceiling (₹)</label>
                <Input
                  type="number"
                  value={scheme.maxBenefitInr}
                  onChange={(e) =>
                    setScheme((s) => ({ ...s, maxBenefitInr: Number(e.target.value) || 0 }))
                  }
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-bold">Benefit Breakdown Line 1</label>
              <Input
                value={scheme.benefitsBreakdown[0]?.en ?? ""}
                onChange={(e) =>
                  setScheme((s) => ({
                    ...s,
                    benefitsBreakdown: [
                      { en: e.target.value, hi: e.target.value, mr: e.target.value },
                      ...s.benefitsBreakdown.slice(1),
                    ],
                  }))
                }
              />
            </div>
          </Card>
        </Tabs.Content>

        {/* ELIGIBILITY RULES & TEST CASES */}
        <Tabs.Content value="rules" className="space-y-4">
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-lg">Structured Eligibility Rules</h2>
              <Button type="button" variant="secondary" size="sm" onClick={addRule}>
                <Plus className="w-4 h-4" />
                <span>Add Rule</span>
              </Button>
            </div>

            <div className="space-y-3">
              {scheme.rules.map((r, idx) => (
                <div
                  key={r.id}
                  className="p-3.5 rounded-input bg-surface-sand border border-surface-border grid gap-3 sm:grid-cols-[150px_120px_1fr_auto] items-center"
                >
                  <SelectNative
                    value={r.field}
                    onChange={(e) => {
                      const next = [...scheme.rules];
                      next[idx] = { ...r, field: e.target.value as EligibilityRule["field"] };
                      setScheme((s) => ({ ...s, rules: next }));
                    }}
                  >
                    <option value="stateCode">State Code</option>
                    <option value="tenure">Land Tenure</option>
                    <option value="activities">Crops/Activities</option>
                    <option value="ageBand">Age Band</option>
                    <option value="bankStatus">Bank Status</option>
                    <option value="incomeBand">Income Band</option>
                  </SelectNative>

                  <SelectNative
                    value={r.severity}
                    onChange={(e) => {
                      const next = [...scheme.rules];
                      next[idx] = { ...r, severity: e.target.value as "HARD" | "SOFT" };
                      setScheme((s) => ({ ...s, rules: next }));
                    }}
                  >
                    <option value="HARD">HARD</option>
                    <option value="SOFT">SOFT</option>
                  </SelectNative>

                  <Input
                    value={r.label.en}
                    onChange={(e) => {
                      const next = [...scheme.rules];
                      next[idx] = {
                        ...r,
                        label: { ...r.label, en: e.target.value },
                      };
                      setScheme((s) => ({ ...s, rules: next }));
                    }}
                  />

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setScheme((s) => ({
                        ...s,
                        rules: s.rules.filter((x) => x.id !== r.id),
                      }))
                    }
                  >
                    <Trash2 className="w-4 h-4 text-brand-terracotta" />
                  </Button>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base">Rule Engine Test Cases Runner</h3>
                <p className="text-xs text-ink-muted">
                  PRD requires testing rules against at least 3 sample farmer profiles before review.
                </p>
              </div>
              <Button type="button" variant="accent" size="sm" onClick={runTestCases}>
                <Play className="w-4 h-4" />
                <span>Run 3 Test Profiles</span>
              </Button>
            </div>

            {testRunResults.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-3">
                {testRunResults.map((tr, i) => (
                  <div key={i} className="p-3 rounded-input bg-surface-sand border border-surface-border text-sm">
                    <p className="font-semibold text-ink">{tr.label}</p>
                    <p className="text-xs font-bold text-brand-teal mt-1 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Outcome: {tr.outcome}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </Tabs.Content>

        {/* DOCUMENTS */}
        <Tabs.Content value="docs">
          <Card className="p-6 space-y-3">
            <h2 className="font-bold text-lg">Required Documents</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {DOCUMENT_TYPES.map((doc) => {
                const selected = scheme.documents.some((d) => d.documentId === doc.id);
                return (
                  <label
                    key={doc.id}
                    className="flex items-center gap-3 p-3 rounded-input border border-surface-border cursor-pointer hover:bg-surface-sand/50"
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setScheme((s) => ({
                            ...s,
                            documents: [
                              ...s.documents,
                              {
                                documentId: doc.id,
                                requirement: "REQUIRED",
                                whyRequired: doc.description,
                              },
                            ],
                          }));
                        } else {
                          setScheme((s) => ({
                            ...s,
                            documents: s.documents.filter((d) => d.documentId !== doc.id),
                          }));
                        }
                      }}
                      className="w-5 h-5 accent-brand-teal"
                    />
                    <span className="text-sm font-semibold">{doc.name.en}</span>
                  </label>
                );
              })}
            </div>
          </Card>
        </Tabs.Content>

        {/* APPLY STEPS & FAQS */}
        <Tabs.Content value="steps">
          <Card className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-lg">Application Steps</h2>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => addStep("ONLINE")}>
                  + Online Step
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => addStep("OFFLINE")}>
                  + Offline Step
                </Button>
              </div>
            </div>
            <div className="space-y-3">
              {scheme.applicationSteps.map((st, idx) => (
                <div key={idx} className="p-3.5 rounded-input bg-surface-sand border border-surface-border space-y-2">
                  <p className="text-xs font-bold text-brand-teal">
                    {st.track} Step #{st.position}
                  </p>
                  <Input
                    value={st.title.en}
                    onChange={(e) => {
                      const next = [...scheme.applicationSteps];
                      next[idx] = { ...st, title: { ...st.title, en: e.target.value } };
                      setScheme((s) => ({ ...s, applicationSteps: next }));
                    }}
                  />
                  <Input
                    value={st.description.en}
                    onChange={(e) => {
                      const next = [...scheme.applicationSteps];
                      next[idx] = {
                        ...st,
                        description: { ...st.description, en: e.target.value },
                      };
                      setScheme((s) => ({ ...s, applicationSteps: next }));
                    }}
                  />
                </div>
              ))}
            </div>
          </Card>
        </Tabs.Content>

        {/* SOURCES */}
        <Tabs.Content value="sources">
          <Card className="p-6 space-y-4">
            <h2 className="font-bold text-lg">Official Source Attachments</h2>
            {scheme.trust.sources.map((src, idx) => (
              <div key={src.id} className="p-4 rounded-input bg-surface-sand border border-surface-border grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold mb-1">Source Title</label>
                  <Input
                    value={src.title}
                    onChange={(e) => {
                      const next = [...scheme.trust.sources];
                      next[idx] = { ...src, title: e.target.value };
                      setScheme((s) => ({
                        ...s,
                        trust: { ...s.trust, sources: next },
                      }));
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Publisher</label>
                  <Input
                    value={src.publisher}
                    onChange={(e) => {
                      const next = [...scheme.trust.sources];
                      next[idx] = { ...src, publisher: e.target.value };
                      setScheme((s) => ({
                        ...s,
                        trust: { ...s.trust, sources: next },
                      }));
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Official URL</label>
                  <Input
                    value={src.url}
                    onChange={(e) => {
                      const next = [...scheme.trust.sources];
                      next[idx] = { ...src, url: e.target.value };
                      setScheme((s) => ({
                        ...s,
                        trust: { ...s.trust, sources: next },
                      }));
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Document Ref / GR Number</label>
                  <Input
                    value={src.docRef ?? ""}
                    onChange={(e) => {
                      const next = [...scheme.trust.sources];
                      next[idx] = { ...src, docRef: e.target.value };
                      setScheme((s) => ({
                        ...s,
                        trust: { ...s.trust, sources: next },
                      }));
                    }}
                  />
                </div>
              </div>
            ))}
          </Card>
        </Tabs.Content>

        {/* TRANSLATIONS */}
        <Tabs.Content value="translations">
          <Card className="p-6 space-y-4">
            <h2 className="font-bold text-lg">Hindi & Marathi Localization Fields</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-bold mb-1">Scheme Name (हिन्दी)</label>
                <Input
                  value={scheme.name.hi}
                  onChange={(e) =>
                    setScheme((s) => ({ ...s, name: { ...s.name, hi: e.target.value } }))
                  }
                />
              </div>
              <div>
                <label className="block text-sm font-bold mb-1">Scheme Name (मराठी)</label>
                <Input
                  value={scheme.name.mr}
                  onChange={(e) =>
                    setScheme((s) => ({ ...s, name: { ...s.name, mr: e.target.value } }))
                  }
                />
              </div>
              <div>
                <label className="block text-sm font-bold mb-1">Short Benefit (हिन्दी)</label>
                <Input
                  value={scheme.shortBenefit.hi}
                  onChange={(e) =>
                    setScheme((s) => ({
                      ...s,
                      shortBenefit: { ...s.shortBenefit, hi: e.target.value },
                    }))
                  }
                />
              </div>
              <div>
                <label className="block text-sm font-bold mb-1">Short Benefit (मराठी)</label>
                <Input
                  value={scheme.shortBenefit.mr}
                  onChange={(e) =>
                    setScheme((s) => ({
                      ...s,
                      shortBenefit: { ...s.shortBenefit, mr: e.target.value },
                    }))
                  }
                />
              </div>
            </div>
          </Card>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
