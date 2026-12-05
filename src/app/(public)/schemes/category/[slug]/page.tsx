import React from "react";
import { SchemeDiscoveryView } from "@/features/discovery/SchemeDiscoveryView";
import type { SectorSlug } from "@/types/domain";

export default async function CategorySchemesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const label = slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return (
    <SchemeDiscoveryView
      initialSector={slug as SectorSlug}
      headingOverride={`${label} Schemes`}
    />
  );
}
