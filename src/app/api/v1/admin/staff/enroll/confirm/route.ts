import { NextRequest } from "next/server";
import { handleAdminStaffEnrollConfirmRequest } from "@/lib/api/adminRouteHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleAdminStaffEnrollConfirmRequest(request);
}
