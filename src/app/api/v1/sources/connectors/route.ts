import { NextRequest } from "next/server";
import { handleGovernmentConnectorsGetRequest } from "@/lib/api/routeHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleGovernmentConnectorsGetRequest(request);
}
