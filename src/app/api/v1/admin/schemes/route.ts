import { NextRequest } from "next/server";
import { handleAdminSchemesListRequest } from "@/lib/api/adminRouteHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleAdminSchemesListRequest(request);
}
