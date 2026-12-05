import { NextRequest } from "next/server";
import { handlePublicErrorReportPostRequest } from "@/lib/api/adminRouteHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handlePublicErrorReportPostRequest(request);
}
