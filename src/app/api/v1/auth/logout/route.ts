import { NextRequest } from "next/server";
import { handleLogoutRequest } from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleLogoutRequest(request);
}
