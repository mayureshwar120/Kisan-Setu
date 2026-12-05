import { NextRequest } from "next/server";
import {
  handleMeReminderDeleteRequest,
  handleMeReminderToggleRequest,
} from "@/lib/api/authRouteHandlers";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleMeReminderToggleRequest(request, id);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleMeReminderDeleteRequest(request, id);
}
