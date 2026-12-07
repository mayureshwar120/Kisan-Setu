import { NextRequest } from "next/server";
import { handleAdminTotpLoginRequest } from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleAdminTotpLoginRequest(request);
}
