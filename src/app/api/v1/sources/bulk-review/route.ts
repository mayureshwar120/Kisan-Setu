import { NextRequest } from "next/server";
import { handleBulkReviewBatchRequest } from "@/lib/api/routeHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleBulkReviewBatchRequest(request);
}
