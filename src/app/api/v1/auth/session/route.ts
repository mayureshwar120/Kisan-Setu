import { NextRequest } from "next/server";
import { handleAuthSessionRequest } from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleAuthSessionRequest(request);
}
