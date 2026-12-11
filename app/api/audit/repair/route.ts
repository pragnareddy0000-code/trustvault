import { repairAuditChain } from "@/lib/audit/verify";
import { requireUser } from "@/lib/auth/current-user";
import { ForbiddenError } from "@/lib/authz/errors";
import { handleRouteError, jsonError, jsonOk } from "@/lib/http/respond";

export async function POST() {
  try {
    const user = await requireUser();
    if (user.role !== "admin") {
      throw new ForbiddenError("Admin role required");
    }

    const result = await repairAuditChain({
      actorId: user.id,
      actorEmail: user.email,
    });

    if (!result.repaired) {
      return jsonError(
        400,
        "CHAIN_ALREADY_INTACT",
        "Audit hash chain is already intact; no repair needed."
      );
    }

    return jsonOk({
      ok: true,
      checkpointSeq: result.checkpointSeq,
      verification: result.verification,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
