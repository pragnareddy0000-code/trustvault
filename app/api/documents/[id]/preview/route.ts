import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/current-user";
import { requireDocumentAccess } from "@/lib/authz/authorize";
import { handleRouteError, jsonError } from "@/lib/http/respond";
import { uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    const documentId = uuidSchema.parse(id);

    await requireDocumentAccess(user.id, documentId, "view");
    return jsonError(410, "GONE", "Use GET /api/documents/:id/view");
  } catch (err) {
    return handleRouteError(err);
  }
}
