import { NextRequest } from "next/server";
import { handleMaharashtraGrRegisterRequest } from "@/lib/api/routeHandlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return handleMaharashtraGrRegisterRequest(request);
}
