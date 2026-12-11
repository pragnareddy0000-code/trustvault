import type { NextRequest } from "next/server";
import { getAuditSummary } from "@/lib/audit/summary";
import { requireUser } from "@/lib/auth/current-user";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { auditSummaryQuerySchema } from "@/lib/validation/schemas";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser({ recordLoginAudit: false });

    const parsed = auditSummaryQuerySchema.parse({
      range: req.nextUrl.searchParams.get("range") ?? undefined,
      tab: req.nextUrl.searchParams.get("tab") ?? undefined,
      documentId: req.nextUrl.searchParams.get("documentId") ?? undefined,
    });

    const summary = await getAuditSummary(user, {
      range: parsed.range,
      documentId: parsed.documentId,
    });

    return jsonOk(summary);
  } catch (err) {
    return handleRouteError(err);
  }
}
