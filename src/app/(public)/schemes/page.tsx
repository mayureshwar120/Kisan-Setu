import React from "react";
import { SchemeDiscoveryView } from "@/features/discovery/SchemeDiscoveryView";

export default async function SchemesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; state?: string }>;
}) {
  const params = await searchParams;
  return (
    <SchemeDiscoveryView
      initialQuery={params.q ?? ""}
      initialState={params.state ?? "ALL"}
    />
  );
}
