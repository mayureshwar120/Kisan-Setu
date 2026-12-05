import { NextRequest } from "next/server";
import { handleStatesRequest } from "@/lib/api/routeHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleStatesRequest(request);
}
