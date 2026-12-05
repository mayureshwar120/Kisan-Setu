import { NextRequest } from "next/server";
import { handleOtpRequest } from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleOtpRequest(request);
}
