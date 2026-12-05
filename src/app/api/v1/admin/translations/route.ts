import { NextRequest } from "next/server";
import {
  handleAdminTranslationsGetRequest,
  handleAdminTranslationsPatchRequest,
} from "@/lib/api/adminRouteHandlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleAdminTranslationsGetRequest(request);
}

export async function PATCH(request: NextRequest) {
  return handleAdminTranslationsPatchRequest(request);
}
