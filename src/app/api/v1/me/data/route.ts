import { NextRequest } from "next/server";
import { handleMeDataGetRequest } from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleMeDataGetRequest(request);
}
