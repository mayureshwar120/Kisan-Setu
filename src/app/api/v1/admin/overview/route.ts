import { NextRequest } from "next/server";
import { handleAdminOverviewRequest } from "@/lib/api/adminRouteHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleAdminOverviewRequest(request);
}
