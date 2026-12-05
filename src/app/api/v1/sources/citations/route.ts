import { NextRequest } from "next/server";
import {
  handleCitationsCreateRequest,
  handleCitationsListRequest,
} from "@/lib/api/routeHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleCitationsListRequest(request);
}

export async function POST(request: NextRequest) {
  return handleCitationsCreateRequest(request);
}
