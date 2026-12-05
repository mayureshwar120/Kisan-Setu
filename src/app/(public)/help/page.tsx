"use client";

import React, { useState } from "react";
import * as Accordion from "@radix-ui/react-accordion";
import {
  AlertTriangle,
  ChevronDown,
  HelpCircle,
  MessageSquareWarning,
  PhoneCall,
  ShieldCheck,
} from "lucide-react";
import { OFFICIAL_HELPLINES } from "@/lib/mock-data/helplines-learn";
import { useAppStore } from "@/lib/store/useAppStore";
import { formatDateShort, getLocalizedText } from "@/lib/utils/format";
import { ReportErrorModal } from "@/components/shared/ReportErrorModal";
import { ExternalOfficialLink } from "@/components/trust/TrustComponents";
import { Button, Card, Input, SelectNative } from "@/components/ui/primitives";

export default function HelpPage() {
  const locale = useAppStore((s) => s.locale);
  const pushToast = useAppStore((s) => s.pushToast);

  const [cbName, setCbName] = useState("");
  const [cbPhone, setCbPhone] = useState("");
  const [cbTopic, setCbTopic] = useState("ELIGIBILITY");
  const [cbConsent, setCbConsent] = useState(false);
  const [cbSubmitted, setCbSubmitted] = useState(false);

  const handleCallbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cbConsent || !cbPhone.trim()) return;
    setCbSubmitted(true);
    pushToast({
      title: "Callback request recorded",
      description: "A vetted FPO / KVK / CSC partner will call with no fee.",
      variant: "success",
    });
  };

  const faqs = [
    {
      id: "h1",
      q: "Does KisanSetu submit my government scheme application?",
      a: "No. KisanSetu is NOT a government portal and never submits applications on your behalf. We help you discover schemes, check preliminary eligibility, prepare documents, and safely open the verified .gov.in portal or offline CSC/office steps.",
    },
    {
      id: "h2",
      q: "Why don't I see an AI chat assistant here?",
      a: "Per our Phase 1 safety and trust plan, the grounded AI assistant ships in Phase 2 only after full state scheme verification and source-grounding tests are completed.",
    },
    {
      id: "h3",
      q: "Do I have to pay any fee to use KisanSetu or request a callback?",
      a: "Never. KisanSetu is completely free for farmers. Beware of anyone demanding commission or UPI charges.",
    },
    {
      id: "h4",
      q: "How do I escalate if my application has been pending for over 45 days?",
      a: "First check status on the official portal using your receipt number, then visit your Taluka Agriculture Officer with your acknowledgment slip, or file a grievance on the Government CPGRAMS portal (pgportal.gov.in).",
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      <div className="space-y-2 max-w-3xl">
        <div className="flex items-center gap-2 text-brand-teal font-bold text-sm">
          <HelpCircle className="w-5 h-5" />
          <span>Help & Official Support</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
          Help Center, Official Helplines & Error Reporting
        </h1>
        <p className="text-ink-muted">
          Verified government helpline numbers, grievance escalation steps, error/fraud reporting, and consent-based partner callbacks.
        </p>
      </div>

      {/* Help Categories + Report Actions */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-5 space-y-3">
          <div className="w-10 h-10 rounded-full bg-brand-teal-soft text-brand-teal flex items-center justify-center">
            <MessageSquareWarning className="w-5 h-5" />
          </div>
          <h2 className="font-bold text-lg text-ink">Found Outdated Info?</h2>
          <p className="text-sm text-ink-muted">
            Flag wrong deadlines, subsidy rates, or broken links directly to our Content Stewards.
          </p>
          <ReportErrorModal triggerLabel="Report an Error" />
        </Card>

        <Card className="p-5 space-y-3 border-brand-terracotta/40">
          <div className="w-10 h-10 rounded-full bg-brand-terracotta-soft text-brand-terracotta flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h2 className="font-bold text-lg text-ink">Spotted a Fake Website?</h2>
          <p className="text-sm text-ink-muted">
            Report suspicious WhatsApp links or agents asking for registration money.
          </p>
          <ReportErrorModal
            defaultCategory="SUSPICIOUS_SITE"
            triggerLabel="Report Suspicious Site"
          />
        </Card>

        <Card className="p-5 space-y-3">
          <div className="w-10 h-10 rounded-full bg-brand-turmeric-soft text-[#8C5A00] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h2 className="font-bold text-lg text-ink">Official Grievance Portal</h2>
          <p className="text-sm text-ink-muted">
            For delayed subsidies or unresolved bank DBT disputes, file directly on CPGRAMS.
          </p>
          <ExternalOfficialLink
            url="https://pgportal.gov.in"
            label="Open CPGRAMS Portal"
            variant="outline"
          />
        </Card>
      </div>

      {/* Official Contact Directory */}
      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold text-ink flex items-center gap-2">
          <PhoneCall className="w-6 h-6 text-brand-teal" />
          Official Helpline Directory
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {OFFICIAL_HELPLINES.map((h) => (
            <Card key={h.id} className="p-5 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-lg text-ink">
                    {getLocalizedText(h.name, locale).value}
                  </h3>
                  <span className="text-xs font-semibold text-brand-teal bg-brand-teal-soft px-2.5 py-0.5 rounded-full">
                    Verified {formatDateShort(h.verifiedAt, locale)}
                  </span>
                </div>
                <p className="text-sm text-ink-muted">
                  {getLocalizedText(h.purpose, locale).value}
                </p>
                <p className="text-xs text-ink-subtle">
                  {h.scope} · {h.hours}
                </p>
              </div>
              <a
                href={`tel:${h.number.split("/")[0]?.trim()}`}
                className="min-h-[46px] px-4 rounded-input bg-brand-teal text-white font-bold text-base inline-flex items-center justify-center gap-2 hover:bg-brand-teal-dark"
              >
                <PhoneCall className="w-4 h-4" />
                <span>Call {h.number}</span>
              </a>
            </Card>
          ))}
        </div>
      </section>

      {/* Callback Request + FAQs */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6 space-y-4">
          <h2 className="text-xl font-extrabold text-ink">
            Request a Free Helper Callback (With Consent)
          </h2>
          <p className="text-sm text-ink-muted">
            Need assistance understanding documents? Request a callback from a vetted FPO / KVK / CSC field partner. Zero fee.
          </p>

          {cbSubmitted ? (
            <div className="p-4 rounded-input bg-trust-verified-bg border border-trust-verified-border space-y-2">
              <p className="font-bold text-trust-verified-fg">
                Callback Request Confirmed
              </p>
              <p className="text-sm text-ink">
                Thank you, {cbName || "Farmer"}. A vetted partner will call {cbPhone} regarding {cbTopic.toLowerCase()} within 1–2 working days.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCbSubmitted(false)}
              >
                Submit Another Request
              </Button>
            </div>
          ) : (
            <form onSubmit={handleCallbackSubmit} className="space-y-4">
              <div>
                <label htmlFor="cb-name" className="block text-sm font-semibold mb-1">
                  Your Name
                </label>
                <Input
                  id="cb-name"
                  required
                  placeholder="e.g. Ramesh Patil"
                  value={cbName}
                  onChange={(e) => setCbName(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="cb-phone" className="block text-sm font-semibold mb-1">
                  10-Digit Mobile Number
                </label>
                <Input
                  id="cb-phone"
                  required
                  type="tel"
                  pattern="[0-9]{10}"
                  placeholder="98XXXXXXXX"
                  value={cbPhone}
                  onChange={(e) => setCbPhone(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="cb-topic" className="block text-sm font-semibold mb-1">
                  What do you need help with?
                </label>
                <SelectNative
                  id="cb-topic"
                  value={cbTopic}
                  onChange={(e) => setCbTopic(e.target.value)}
                >
                  <option value="ELIGIBILITY">Understanding eligibility rules</option>
                  <option value="DOCUMENTS">Preparing 7/12, bank seeding, or tenancy documents</option>
                  <option value="PORTAL">Finding nearest CSC / Agriculture Office</option>
                  <option value="PENDING">Pending or rejected application follow-up</option>
                </SelectNative>
              </div>
              <label className="flex items-start gap-2.5 text-xs sm:text-sm cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={cbConsent}
                  onChange={(e) => setCbConsent(e.target.checked)}
                  className="w-5 h-5 mt-0.5 accent-brand-teal shrink-0"
                />
                <span className="text-ink-muted">
                  I give explicit consent (under DPDP 2023) for KisanSetu to share my name, phone number, and topic with a vetted FPO/KVK/CSC helper solely to call me back.
                </span>
              </label>
              <Button type="submit" variant="primary" className="w-full">
                Request Free Callback
              </Button>
            </form>
          )}
        </Card>

        <Card className="p-6 space-y-4">
          <h2 className="text-xl font-extrabold text-ink">
            Common Questions About KisanSetu
          </h2>
          <Accordion.Root type="multiple" className="space-y-2.5">
            {faqs.map((f) => (
              <Accordion.Item
                key={f.id}
                value={f.id}
                className="border border-surface-border rounded-input overflow-hidden"
              >
                <Accordion.Header>
                  <Accordion.Trigger className="w-full min-h-[48px] px-4 py-3 text-left font-bold text-ink bg-surface-sand/50 flex items-center justify-between gap-2 group cursor-pointer">
                    <span>{f.q}</span>
                    <ChevronDown className="w-4 h-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" />
                  </Accordion.Trigger>
                </Accordion.Header>
                <Accordion.Content className="px-4 py-3 text-sm text-ink-muted border-t border-surface-border bg-surface-white leading-relaxed">
                  {f.a}
                </Accordion.Content>
              </Accordion.Item>
            ))}
          </Accordion.Root>
        </Card>
      </div>
    </div>
  );
}
