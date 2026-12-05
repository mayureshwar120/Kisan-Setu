import { NextRequest } from "next/server";
import { handleSchemeDetailRequest } from "@/lib/api/routeHandlers";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  return handleSchemeDetailRequest(request, slug);
}
