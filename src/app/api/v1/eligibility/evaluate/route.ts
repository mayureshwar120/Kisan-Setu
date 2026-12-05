import { NextRequest } from "next/server";
import { handleEligibilityEvaluateRequest } from "@/lib/api/routeHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleEligibilityEvaluateRequest(request);
}
