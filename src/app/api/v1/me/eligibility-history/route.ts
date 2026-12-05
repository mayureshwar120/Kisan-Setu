import { NextRequest } from "next/server";
import { handleMeEligibilityHistoryRequest } from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleMeEligibilityHistoryRequest(request);
}
