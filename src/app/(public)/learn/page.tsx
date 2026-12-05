"use client";

import React, { useState } from "react";
import {
  BookOpen,
  FileText,
  PlayCircle,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { DOCUMENT_TYPES } from "@/lib/mock-data/documents";
import { AGRICULTURE_GLOSSARY, LEARN_VIDEOS } from "@/lib/mock-data/helplines-learn";
import { useAppStore } from "@/lib/store/useAppStore";
import { getLocalizedText } from "@/lib/utils/format";
import { FraudWarningBanner } from "@/components/trust/TrustComponents";
import { AudioReaderButton } from "@/components/layout/GlobalControls";
import { Card } from "@/components/ui/primitives";

export default function LearnPage() {
  const locale = useAppStore((s) => s.locale);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(LEARN_VIDEOS[0]?.id ?? null);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-12">
      <div className="space-y-2 max-w-3xl">
        <div className="flex items-center gap-2 text-brand-teal font-bold text-sm">
          <BookOpen className="w-5 h-5" />
          <span>Farmer Knowledge Hub</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
          Learn: Documents, Scheme Terms & Fraud Safety
        </h1>
        <p className="text-ink-muted">
          Plain-language explanations of land records, bank Aadhaar seeding, glossary words, and how to stay safe from fake scheme websites.
        </p>
      </div>

      {/* Fraud Awareness Section */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-6 h-6 text-brand-terracotta" />
          <h2 className="text-2xl font-extrabold text-ink">
            Fraud Awareness: Spot Fake Portals & Middlemen
          </h2>
        </div>
        <FraudWarningBanner />
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              title: "Check the Domain Ending",
              body: "Official Indian portals end in .gov.in or .nic.in (e.g. pmkisan.gov.in, mahadbt.maharashtra.gov.in). Avoid look-alike .com, .org, or .xyz links.",
            },
            {
              title: "No Advance UPI Fees",
              body: "Never transfer ₹500 or ₹2,500 via PhonePe/GPay to 'unlock' a solar pump or subsidy. Government portals never collect fees via personal UPI.",
            },
            {
              title: "Keep OTP & Aadhaar PIN Private",
              body: "Only enter OTPs yourself on official portals or at a verified CSC counter where you receive a printed receipt.",
            },
          ].map((tip, i) => (
            <Card key={i} className="p-5 space-y-1.5">
              <h3 className="font-bold text-base text-ink">{tip.title}</h3>
              <p className="text-sm text-ink-muted leading-relaxed">{tip.body}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Documents Explained */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <FileText className="w-6 h-6 text-brand-teal" />
          <h2 className="text-2xl font-extrabold text-ink">Documents Explained</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {DOCUMENT_TYPES.map((doc) => (
            <Card key={doc.id} className="p-5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-bold text-lg text-ink">
                  {getLocalizedText(doc.name, locale).value}
                </h3>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-brand-teal-soft text-brand-teal shrink-0">
                  {doc.typicalCost}
                </span>
              </div>
              <p className="text-sm text-ink-muted">
                {getLocalizedText(doc.description, locale).value}
              </p>
              <p className="text-xs text-ink">
                <strong>Where to get:</strong> {getLocalizedText(doc.whereToGet, locale).value}
              </p>
              <p className="text-xs text-ink-muted">
                <strong>Time:</strong> {doc.typicalTime} · <strong>Validity:</strong> {doc.validity}
              </p>
            </Card>
          ))}
        </div>
      </section>

      {/* Agriculture Scheme Glossary */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-brand-teal" />
          <h2 className="text-2xl font-extrabold text-ink">
            Agriculture Scheme Glossary
          </h2>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {AGRICULTURE_GLOSSARY.map((item) => {
            const term = getLocalizedText(item.term, locale).value;
            const exp = getLocalizedText(item.plainExplanation, locale).value;
            return (
              <Card key={item.id} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-lg text-ink">{term}</h3>
                  <AudioReaderButton text={`${term}. ${exp}`} label="Listen" />
                </div>
                <p className="text-sm text-ink-muted leading-relaxed">{exp}</p>
                <p className="text-xs font-semibold text-brand-teal bg-brand-teal-soft/50 p-2.5 rounded-input">
                  Example: {getLocalizedText(item.example, locale).value}
                </p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Video & Step Guides */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <PlayCircle className="w-6 h-6 text-brand-teal" />
          <h2 className="text-2xl font-extrabold text-ink">
            How-To Video & Transcript Guides
          </h2>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          {LEARN_VIDEOS.map((vid) => {
            const active = activeVideoId === vid.id;
            return (
              <Card
                key={vid.id}
                className={`p-5 space-y-3 border-2 ${
                  active ? "border-brand-teal" : "border-surface-border"
                }`}
              >
                <div className="aspect-video rounded-input bg-brand-teal-dark text-white flex flex-col items-center justify-center p-4 text-center space-y-2">
                  <PlayCircle className="w-12 h-12 text-brand-turmeric" />
                  <p className="text-xs font-bold uppercase tracking-wider text-brand-turmeric">
                    {vid.category} · {vid.duration}
                  </p>
                  <p className="text-sm font-semibold">
                    {getLocalizedText(vid.title, locale).value}
                  </p>
                </div>

                <p className="text-sm text-ink-muted">
                  {getLocalizedText(vid.summary, locale).value}
                </p>

                <button
                  type="button"
                  onClick={() => setActiveVideoId(active ? null : vid.id)}
                  className="text-xs font-bold text-brand-teal hover:underline cursor-pointer"
                >
                  {active ? "Hide step-by-step transcript" : "Read step-by-step transcript"}
                </button>

                {active && (
                  <div className="p-3 rounded-input bg-surface-sand text-xs space-y-1.5 border border-surface-border">
                    {vid.transcriptSteps.map((step, idx) => (
                      <p key={idx} className="text-ink">
                        {getLocalizedText(step, locale).value}
                      </p>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
