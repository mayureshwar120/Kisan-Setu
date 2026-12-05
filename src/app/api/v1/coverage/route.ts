import { NextRequest } from "next/server";
import { handleCoverageRequest } from "@/lib/api/routeHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleCoverageRequest(request);
}
