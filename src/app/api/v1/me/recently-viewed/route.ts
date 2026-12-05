import { NextRequest } from "next/server";
import { handleMeRecentlyViewedRequest } from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleMeRecentlyViewedRequest(request);
}
