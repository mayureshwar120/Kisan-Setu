"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  ExternalLink,
  FileSearch,
  Globe2,
  Layers,
} from "lucide-react";
import {
  OFFICIAL_SOURCE_INVENTORY,
  computeInventoryMissingFields,
  filterSourceInventory,
  summarizeInventoryCoverage,
  type InventoryJurisdiction,
  type SourceInventoryEntry,
} from "@/integrations/government/shared/source-inventory";
import type { AcquisitionLifecycleStage } from "@/integrations/government/shared/extraction";
import { getAcquisitionLifecycleBadge } from "@/integrations/government/shared/labels";
import { Button, Card, Input, SelectNative } from "@/components/ui/primitives";

const LIFECYCLE_STAGES: {
  stage: AcquisitionLifecycleStage;
  note: string;
}[] = [
  {
    stage: "SOURCE_DISCOVERED",
    note: "Official .gov.in / .nic.in portal cataloged; not yet ingested.",
  },
  {
    stage: "IMPORTED_UNVERIFIED",
    note: "Parsed/uploaded to staging; hidden from citizen discovery.",
  },
  {
    stage: "UNDER_REVIEW",
    note: "Locked in two-person review queue for primary GR/guideline check.",
  },
  {
    stage: "VERIFIED",
    note: "Approved by reviewer; immutable version ready to publish.",
  },
  {
    stage: "PUBLISHED",
    note: "Live in public API & farmer discovery for verified rules only.",
  },
];

interface SourceInventoryExplorerProps {
  onLoadIntoPreview: (entry: SourceInventoryEntry) => void;
}

export function SourceInventoryExplorer({
  onLoadIntoPreview,
}: SourceInventoryExplorerProps) {
  const [jurisdiction, setJurisdiction] = useState<
    InventoryJurisdiction | "ALL"
  >("ALL");
  const [category, setCategory] = useState<string>("ALL");
  const [department, setDepartment] = useState<string>("ALL");
  const [lifecycleStatus, setLifecycleStatus] = useState<
    AcquisitionLifecycleStage | "ALL"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const coverage = useMemo(() => summarizeInventoryCoverage(), []);

  const categoryOptions = useMemo(() => {
    const relevant = OFFICIAL_SOURCE_INVENTORY.filter((item) =>
      jurisdiction === "ALL" ? true : item.jurisdiction === jurisdiction
    );
    return Array.from(new Set(relevant.map((item) => item.category))).sort();
  }, [jurisdiction]);

  const filteredEntries = useMemo(
    () =>
      filterSourceInventory({
        jurisdiction,
        category,
        department,
        status: lifecycleStatus,
        q: searchQuery,
      }),
    [jurisdiction, category, department, lifecycleStatus, searchQuery]
  );

  return (
    <div className="space-y-4">
      {/* 5-Stage Lifecycle Distinction */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-brand-teal" />
            <h2 className="font-bold text-sm text-ink">
              Scheme Acquisition Lifecycle Stages (Strict Citizens-Only-See-Published Gate)
            </h2>
          </div>
          <span className="text-xs text-ink-muted">
            {coverage.totalDiscovered} official sources tracked ({coverage.centralCount} Central across {coverage.centralCategoriesCovered.length} categories · {coverage.maharashtraCount} Maharashtra across {coverage.maharashtraCategoriesCovered.length} categories)
          </span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {LIFECYCLE_STAGES.map(({ stage, note }) => {
            const badge = getAcquisitionLifecycleBadge(stage);
            return (
              <div
                key={stage}
                className="p-2.5 rounded-input border border-surface-border bg-surface-sand/40 space-y-1"
              >
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full inline-block ${badge.className}`}
                >
                  {badge.label}
                </span>
                <p className="text-[11px] text-ink-muted leading-snug">{note}</p>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Official Central & Maharashtra Source Inventory */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Globe2 className="w-5 h-5 text-brand-teal" />
            <div>
              <h2 className="font-bold text-lg text-ink">
                Official Government Source Inventory (Central & Maharashtra)
              </h2>
              <p className="text-xs text-ink-muted">
                Primary .gov.in / .nic.in catalog with explicit UNKNOWN tracking for unverified details.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-surface-sand border border-surface-border text-ink">
            Showing {filteredEntries.length} of {OFFICIAL_SOURCE_INVENTORY.length}
          </span>
        </div>

        {/* Filters */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <SelectNative
            aria-label="Filter by jurisdiction"
            value={jurisdiction}
            onChange={(e) => {
              setJurisdiction(e.target.value as InventoryJurisdiction | "ALL");
              setCategory("ALL");
            }}
          >
            <option value="ALL">All Jurisdictions ({OFFICIAL_SOURCE_INVENTORY.length})</option>
            <option value="CENTRAL">Central Government ({coverage.centralCount})</option>
            <option value="MAHARASHTRA">Maharashtra Government ({coverage.maharashtraCount})</option>
          </SelectNative>

          <SelectNative
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="ALL">All Categories</option>
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </SelectNative>

          <SelectNative
            aria-label="Filter by department"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
          >
            <option value="ALL">All Ministries / Departments</option>
            {coverage.departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </SelectNative>

          <SelectNative
            aria-label="Filter by verification status"
            value={lifecycleStatus}
            onChange={(e) =>
              setLifecycleStatus(
                e.target.value as AcquisitionLifecycleStage | "ALL"
              )
            }
          >
            <option value="ALL">All Lifecycle Statuses</option>
            {LIFECYCLE_STAGES.map(({ stage }) => (
              <option key={stage} value={stage}>
                {getAcquisitionLifecycleBadge(stage).label}
              </option>
            ))}
          </SelectNative>

          <Input
            aria-label="Search discovered schemes"
            placeholder="Search name, ID, ministry..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Inventory Table */}
        <div className="overflow-x-auto border border-surface-border rounded-input">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-sand border-b border-surface-border uppercase text-ink-muted">
                <th className="py-2.5 px-3 font-bold">Scheme & Jurisdiction</th>
                <th className="py-2.5 px-3 font-bold">Category & Department</th>
                <th className="py-2.5 px-3 font-bold">Official Sources & Dates</th>
                <th className="py-2.5 px-3 font-bold">Missing Fields (UNKNOWN)</th>
                <th className="py-2.5 px-3 font-bold">Status & Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border/70">
              {filteredEntries.map((entry) => {
                const badge = getAcquisitionLifecycleBadge(
                  entry.acquisitionStatus
                );
                const missingFields = computeInventoryMissingFields(entry);
                return (
                  <tr key={entry.id} className="hover:bg-surface-sand/30 align-top">
                    <td className="py-3 px-3 space-y-1 max-w-[240px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded bg-surface-sand font-bold text-[10px]">
                          {entry.jurisdiction}
                        </span>
                        <span className="font-mono text-[10px] text-ink-muted">
                          {entry.externalSchemeIdHint}
                        </span>
                      </div>
                      <p className="font-bold text-ink text-sm leading-snug">
                        {entry.schemeName.en}
                      </p>
                      {entry.schemeName.mr && (
                        <p className="text-ink-muted">{entry.schemeName.mr}</p>
                      )}
                    </td>

                    <td className="py-3 px-3 space-y-1 max-w-[210px]">
                      <p className="font-bold text-brand-teal">{entry.category}</p>
                      <p className="text-ink-muted">
                        {entry.responsibleMinistryOrDepartment}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        Lang: <strong>{entry.sourceLanguage.toUpperCase()}</strong>
                        {entry.translationStatus.mrOriginalPreserved
                          ? " · Marathi authoritative"
                          : ""}
                        {" · "}
                        EN: {entry.translationStatus.enStatus}
                      </p>
                    </td>

                    <td className="py-3 px-3 space-y-1 max-w-[250px]">
                      <a
                        href={entry.officialSchemeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-brand-teal hover:underline break-all"
                      >
                        <span>Official Portal</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                      {entry.officialGuidelineUrl !== "UNKNOWN" ? (
                        <div>
                          <a
                            href={entry.officialGuidelineUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-ink-muted hover:underline"
                          >
                            <span>Guideline / GR ({entry.sourceDocumentType})</span>
                            <ArrowUpRight className="w-3 h-3 shrink-0" />
                          </a>
                        </div>
                      ) : (
                        <p className="text-[#8C5A00]">
                          Guideline URL: <strong>UNKNOWN</strong>
                        </p>
                      )}
                      <p className="text-ink-muted">
                        Published:{" "}
                        <strong>{entry.publicationDate}</strong> · Retrieved:{" "}
                        {entry.retrievalDate}
                      </p>
                    </td>

                    <td className="py-3 px-3 max-w-[220px]">
                      {missingFields.length === 0 ? (
                        <span className="text-brand-teal font-semibold">
                          All 15 fields extracted
                        </span>
                      ) : (
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-brand-turmeric-soft text-[#8C5A00] font-bold">
                            <AlertCircle className="w-3 h-3" />
                            <span>{missingFields.length} UNKNOWN</span>
                          </span>
                          <p className="text-[11px] text-ink-muted leading-snug">
                            {missingFields.join(", ")}
                          </p>
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-3 space-y-2 whitespace-nowrap">
                      <div>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-full inline-block ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onLoadIntoPreview(entry)}
                      >
                        <FileSearch className="w-3.5 h-3.5" />
                        <span>Load into Preview</span>
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
