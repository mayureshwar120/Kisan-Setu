import { NextRequest } from "next/server";
import { handleGovernmentImportPreviewRequest } from "@/lib/api/routeHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleGovernmentImportPreviewRequest(request);
}
