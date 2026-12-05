import { NextRequest } from "next/server";
import { handleMeSavedSchemeToggleRequest } from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleMeSavedSchemeToggleRequest(request);
}
