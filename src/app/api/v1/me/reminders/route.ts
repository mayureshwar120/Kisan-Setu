import { NextRequest } from "next/server";
import { handleMeRemindersCreateRequest } from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleMeRemindersCreateRequest(request);
}
