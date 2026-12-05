import React from "react";
import { SchemeDiscoveryView } from "@/features/discovery/SchemeDiscoveryView";

export default async function DistrictSchemesPage({
  params,
}: {
  params: Promise<{ code: string; district: string }>;
}) {
  const { code, district } = await params;
  const stateCode = code.toUpperCase();
  const distCode = district.toUpperCase();
  return (
    <SchemeDiscoveryView
      initialState={stateCode}
      initialDistrict={distCode}
      headingOverride={`Schemes in ${distCode}, ${stateCode}`}
    />
  );
}
