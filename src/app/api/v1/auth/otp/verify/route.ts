import { NextRequest } from "next/server";
import { handleOtpVerifyRequest } from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleOtpVerifyRequest(request);
}
