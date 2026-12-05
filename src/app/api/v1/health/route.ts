import { NextRequest } from "next/server";
import { handleHealthRequest } from "@/lib/api/routeHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleHealthRequest(request);
}
