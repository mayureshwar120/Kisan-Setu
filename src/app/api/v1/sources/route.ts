import { NextRequest } from "next/server";
import {
  handleSourcesCreateRequest,
  handleSourcesListRequest,
} from "@/lib/api/routeHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleSourcesListRequest(request);
}

export async function POST(request: NextRequest) {
  return handleSourcesCreateRequest(request);
}
