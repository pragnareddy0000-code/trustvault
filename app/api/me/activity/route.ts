import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/current-user";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { getMyRecentActivity } from "@/lib/profile/service";
import { meActivityQuerySchema } from "@/lib/validation/schemas";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser({ recordLoginAudit: false });
    const parsed = meActivityQuerySchema.parse({
      limit: req.nextUrl.searchParams.get("limit") ?? undefined,
    });

    const items = await getMyRecentActivity(user, parsed.limit);
    return jsonOk({ items, limit: parsed.limit });
  } catch (err) {
    return handleRouteError(err);
  }
}
