import { NextRequest } from "next/server";
import { handleGovernmentImportExecuteRequest } from "@/lib/api/routeHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleGovernmentImportExecuteRequest(request);
}
