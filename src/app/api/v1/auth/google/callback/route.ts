import { NextRequest } from "next/server";
import { handleGoogleCallbackRequest } from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleGoogleCallbackRequest(request);
}
