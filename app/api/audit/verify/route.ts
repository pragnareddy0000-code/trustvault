import { verifyAuditChain } from "@/lib/audit/verify";
import { requireUser } from "@/lib/auth/current-user";
import { ForbiddenError } from "@/lib/authz/errors";
import { handleRouteError, jsonOk } from "@/lib/http/respond";

export async function GET() {
  try {
    const user = await requireUser();
    if (user.role !== "admin") {
      throw new ForbiddenError("Admin role required");
    }

    const result = await verifyAuditChain();
    return jsonOk(result, result.ok ? 200 : 409);
  } catch (err) {
    return handleRouteError(err);
  }
}

