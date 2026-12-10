import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/current-user";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { sealAuditQuery } from "@/lib/realtime/queries";
import { realtimeRequestSchema } from "@/lib/validation/schemas";

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    let parsedBody = { limit: 50 };
    try {
      const raw = await req.json();
      parsedBody = realtimeRequestSchema.parse(raw);
    } catch {
      // Allow empty body
    }

    const sealedQuery = await sealAuditQuery({
      userId: user.id,
      role: user.role,
      limit: parsedBody.limit,
    });

    return jsonOk({ sealedQuery });
  } catch (err) {
    return handleRouteError(err);
  }
}

