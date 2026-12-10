import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { auditLog, documents, shares } from "@/db/schema";
import { getRealtime } from "./server";

/**
 * Seals a live query for documents actively shared with `userId`.
 * The userId always comes from the verified server session, never from request input.
 * Every camelCase selection key whose DB column is snake_case uses an explicit
 * SQL alias matching the key, as required by `@neon/realtime-drizzle`.
 */
export async function sealSharedWithMeQuery(userId: string, limit = 50) {
  const realtime = getRealtime();
  const query = db
    .select({
      shareId: sql<string>`${shares.id}`.as("shareId"),
      documentId: sql<string>`${documents.id}`.as("documentId"),
      title: documents.title,
      originalFilename: sql<string>`${documents.originalFilename}`.as(
        "originalFilename"
      ),
      mimeType: sql<string>`${documents.mimeType}`.as("mimeType"),
      sizeBytes: sql<number>`${documents.sizeBytes}`.as("sizeBytes"),
      permission: shares.permission,
      expiresAt: sql<Date | null>`${shares.expiresAt}`.as("expiresAt"),
      ownerId: sql<string>`${documents.ownerId}`.as("ownerId"),
      sharedAt: sql<Date>`${shares.createdAt}`.as("sharedAt"),
      documentCreatedAt: sql<Date>`${documents.createdAt}`.as(
        "documentCreatedAt"
      ),
    })
    .from(shares)
    .innerJoin(documents, eq(shares.documentId, documents.id))
    .where(
      and(
        eq(shares.granteeId, userId),
        isNull(shares.revokedAt),
        isNull(documents.deletedAt)
      )
    )
    .orderBy(desc(shares.createdAt))
    .limit(limit);

  return realtime.seal({ query });
}

const auditLiveSelection = {
  seq: auditLog.seq,
  id: auditLog.id,
  actorId: sql<string | null>`${auditLog.actorId}`.as("actorId"),
  actorEmail: sql<string | null>`${auditLog.actorEmail}`.as("actorEmail"),
  action: auditLog.action,
  documentId: sql<string | null>`${auditLog.documentId}`.as("documentId"),
  shareId: sql<string | null>`${auditLog.shareId}`.as("shareId"),
  metadata: auditLog.metadata,
  entryHash: sql<string>`${auditLog.entryHash}`.as("entryHash"),
  createdAt: sql<Date>`${auditLog.createdAt}`.as("createdAt"),
};

/**
 * Seals a live query for the audit log scoped to either:
 * - all entries (when caller is admin), or
 * - entries for documents owned by caller (when caller is non-admin).
 */
export async function sealAuditQuery(params: {
  userId: string;
  role: "user" | "admin";
  limit?: number;
}) {
  const realtime = getRealtime();
  const limit = params.limit ?? 50;

  if (params.role === "admin") {
    const query = db
      .select(auditLiveSelection)
      .from(auditLog)
      .orderBy(desc(auditLog.seq))
      .limit(limit);

    return realtime.seal({ query });
  }

  const query = db
    .select(auditLiveSelection)
    .from(auditLog)
    .leftJoin(documents, eq(auditLog.documentId, documents.id))
    .where(
      or(
        eq(documents.ownerId, params.userId),
        and(isNull(auditLog.documentId), eq(auditLog.actorId, params.userId))
      )
    )
    .orderBy(desc(auditLog.seq))
    .limit(limit);

  return realtime.seal({ query });
}
