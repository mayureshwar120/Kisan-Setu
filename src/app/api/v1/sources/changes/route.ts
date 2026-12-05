import { NextRequest } from "next/server";
import {
  handleSourceChangesCreateRequest,
  handleSourceChangesListRequest,
  handleSourceChangesTriageRequest,
} from "@/lib/api/routeHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleSourceChangesListRequest(request);
}

export async function POST(request: NextRequest) {
  return handleSourceChangesCreateRequest(request);
}

export async function PATCH(request: NextRequest) {
  return handleSourceChangesTriageRequest(request);
}
