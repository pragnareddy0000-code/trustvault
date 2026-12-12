import { and, count, eq, gt, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { documents, shares } from "@/db/schema";
import { requireUser } from "@/lib/auth/current-user";
import { handleRouteError, jsonOk } from "@/lib/http/respond";

export async function GET() {
  try {
    const user = await requireUser();

    const [[ownedCountRow], [sharedCountRow]] = await Promise.all([
      db
        .select({ value: count() })
        .from(documents)
        .where(and(eq(documents.ownerId, user.id), isNull(documents.deletedAt))),
      db
        .select({ value: count() })
        .from(shares)
        .innerJoin(documents, eq(shares.documentId, documents.id))
        .where(
          and(
            eq(shares.granteeId, user.id),
            isNull(shares.revokedAt),
            or(isNull(shares.expiresAt), gt(shares.expiresAt, sql`now()`)),
            isNull(documents.deletedAt)
          )
        ),
    ]);

    return jsonOk({
      ownedCount: Number(ownedCountRow?.value ?? 0),
      sharedCount: Number(sharedCountRow?.value ?? 0),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
