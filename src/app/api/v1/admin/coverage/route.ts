import { NextRequest } from "next/server";
import {
  handleAdminCoverageGetRequest,
  handleAdminCoveragePatchRequest,
} from "@/lib/api/adminRouteHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleAdminCoverageGetRequest(request);
}

export async function PATCH(request: NextRequest) {
  return handleAdminCoveragePatchRequest(request);
}
