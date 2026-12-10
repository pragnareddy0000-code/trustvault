import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/current-user";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { revokeOneOtherSession } from "@/lib/profile/service";

type RouteContext = { params: Promise<{ sessionId: string }> };

export async function DELETE(_req: NextRequest, ctx: RouteContext) {
  try {
    const user = await requireUser();
    const { sessionId } = await ctx.params;
    const result = await revokeOneOtherSession(user, sessionId);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
