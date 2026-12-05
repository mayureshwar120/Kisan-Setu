import { NextRequest } from "next/server";
import { handleMeApplicationUpdateRequest } from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleMeApplicationUpdateRequest(request, id);
}
