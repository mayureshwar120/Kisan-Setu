import { NextRequest } from "next/server";
import { handleMeAccountDeleteRequest } from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function DELETE(request: NextRequest) {
  return handleMeAccountDeleteRequest(request);
}
