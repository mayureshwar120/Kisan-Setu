import { NextRequest } from "next/server";
import { handleAdminUsersAuditGetRequest } from "@/lib/api/adminRouteHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleAdminUsersAuditGetRequest(request);
}
