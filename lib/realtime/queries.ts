import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { auditLog, documents, shares } from "@/db/schema";
import { getRealtime } from "./server";

/**
 * Seals a live query for documents actively shared with `userId`.
 * The userId always comes from the verified server session, never from request input.
 */
export async function sealSharedWithMeQuery(userId: string, limit = 50) {
  const realtime = getRealtime();
  const query = db
    .select({
      shareId: shares.id,
      documentId: documents.id,
      title: documents.title,
      originalFilename: documents.originalFilename,
      mimeType: documents.mimeType,
      sizeBytes: documents.sizeBytes,
      permission: shares.permission,
      expiresAt: shares.expiresAt,
      ownerId: documents.ownerId,
      sharedAt: shares.createdAt,
      documentCreatedAt: documents.createdAt,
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
      .select({
        seq: auditLog.seq,
        id: auditLog.id,
        actorId: auditLog.actorId,
        actorEmail: auditLog.actorEmail,
        action: auditLog.action,
        documentId: auditLog.documentId,
        shareId: auditLog.shareId,
        metadata: auditLog.metadata,
        entryHash: auditLog.entryHash,
        createdAt: auditLog.createdAt,
      })
      .from(auditLog)
      .orderBy(desc(auditLog.seq))
      .limit(limit);

    return realtime.seal({ query });
  }

  const query = db
    .select({
      seq: auditLog.seq,
      id: auditLog.id,
      actorId: auditLog.actorId,
      actorEmail: auditLog.actorEmail,
      action: auditLog.action,
      documentId: auditLog.documentId,
      shareId: auditLog.shareId,
      metadata: auditLog.metadata,
      entryHash: auditLog.entryHash,
      createdAt: auditLog.createdAt,
    })
    .from(auditLog)
    .innerJoin(documents, eq(auditLog.documentId, documents.id))
    .where(eq(documents.ownerId, params.userId))
    .orderBy(desc(auditLog.seq))
    .limit(limit);

  return realtime.seal({ query });
}

