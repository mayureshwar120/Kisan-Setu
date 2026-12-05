import { NextRequest } from "next/server";
import { handleMePreferencesPatchRequest } from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest) {
  return handleMePreferencesPatchRequest(request);
}
