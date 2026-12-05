import React from "react";
import { SchemeDiscoveryView } from "@/features/discovery/SchemeDiscoveryView";

export default async function StateSchemesPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const normalized = code.toUpperCase();
  return (
    <SchemeDiscoveryView
      initialState={normalized}
      headingOverride={`Schemes in ${normalized}`}
    />
  );
}
