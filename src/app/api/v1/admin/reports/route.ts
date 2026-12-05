import { NextRequest } from "next/server";
import {
  handleAdminReportsGetRequest,
  handleAdminReportsPatchRequest,
} from "@/lib/api/adminRouteHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleAdminReportsGetRequest(request);
}

export async function PATCH(request: NextRequest) {
  return handleAdminReportsPatchRequest(request);
}
