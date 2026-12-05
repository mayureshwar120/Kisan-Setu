import { NextRequest } from "next/server";
import { handleAdminBulkReviewSessionRequest } from "@/lib/api/adminRouteHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleAdminBulkReviewSessionRequest(request);
}
