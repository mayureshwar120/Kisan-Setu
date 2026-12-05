import { NextRequest } from "next/server";
import { handleAdminImportExecuteSessionRequest } from "@/lib/api/adminRouteHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleAdminImportExecuteSessionRequest(request);
}
