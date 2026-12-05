import { NextRequest } from "next/server";
import { handleGoogleStartRequest } from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleGoogleStartRequest(request);
}
