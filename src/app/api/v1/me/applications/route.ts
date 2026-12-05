import { NextRequest } from "next/server";
import { handleMeApplicationsCreateRequest } from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleMeApplicationsCreateRequest(request);
}
