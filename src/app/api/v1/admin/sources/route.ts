import { NextRequest } from "next/server";
import {
  handleAdminLinkHealthRunRequest,
  handleAdminSourcesGetRequest,
} from "@/lib/api/adminRouteHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleAdminSourcesGetRequest(request);
}

export async function POST(request: NextRequest) {
  return handleAdminLinkHealthRunRequest(request);
}
