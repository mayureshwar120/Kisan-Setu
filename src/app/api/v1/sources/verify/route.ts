import { NextRequest } from "next/server";
import { handleAutomatedVerifyBatchRequest } from "@/lib/api/routeHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleAutomatedVerifyBatchRequest(request);
}
