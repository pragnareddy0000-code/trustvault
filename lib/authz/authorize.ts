import { and, eq, gt, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { documents, profiles, shares } from "@/db/schema";
import { ForbiddenError, NotFoundError } from "./errors";
import {
  hasRequiredLevel,
  type AccessLevel,
  type DocumentOperation,
} from "./policy";

export interface AuthorizationContext {
  level: AccessLevel;
  documentId: string;
  shareId?: string;
  expiresAt?: Date | null;
  ownerId: string;
  mimeType: string;
  objectKey: string;
  originalFilename: string;
  title: string;
  sizeBytes: number;
}

/**
 * Single authoritative access-control check for every document operation.
 * Performs a live database read (no caching) so revokes and soft-deletes take
 * effect immediately. Deny by default.
 */
export async function authorize(
  userId: string,
  documentId: string
): Promise<{
  level: AccessLevel;
  document: Omit<AuthorizationContext, "level"> | null;
}> {
  const rows = await db
    .select({
      docId: documents.id,
      ownerId: documents.ownerId,
      mimeType: documents.mimeType,
      objectKey: documents.objectKey,
      originalFilename: documents.originalFilename,
      title: documents.title,
      sizeBytes: documents.sizeBytes,
      deletedAt: documents.deletedAt,
      callerRole: profiles.role,
      shareId: shares.id,
      sharePermission: shares.permission,
      shareExpiresAt: shares.expiresAt,
    })
    .from(documents)
    .leftJoin(profiles, eq(profiles.id, userId))
    .leftJoin(
      shares,
      and(
        eq(shares.documentId, documents.id),
        eq(shares.granteeId, userId),
        isNull(shares.revokedAt),
        or(isNull(shares.expiresAt), gt(shares.expiresAt, sql`now()`))
      )
    )
    .where(and(eq(documents.id, documentId), isNull(documents.deletedAt)))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return { level: "none", document: null };
  }

  let level: AccessLevel = "none";
  if (row.callerRole === "admin") {
    level = "admin";
  } else if (row.ownerId === userId) {
    level = "owner";
  } else if (row.sharePermission === "download") {
    level = "download";
  } else if (row.sharePermission === "view") {
    level = "view";
  } else if (row.sharePermission === "view_once") {
    level = "view_once";
  }

  if (level === "none") {
    return { level: "none", document: null };
  }

  return {
    level,
    document: {
      documentId: row.docId,
      shareId: row.shareId ?? undefined,
      expiresAt: row.shareExpiresAt ?? null,
      ownerId: row.ownerId,
      mimeType: row.mimeType,
      objectKey: row.objectKey,
      originalFilename: row.originalFilename,
      title: row.title,
      sizeBytes: row.sizeBytes,
    },
  };
}

/**
 * Enforces an operation against `authorize()`.
 * - `none` -> 404 NotFoundError (avoids leaking existence of private documents)
 * - lower than required level -> 403 ForbiddenError
 */
export async function requireDocumentAccess(
  userId: string,
  documentId: string,
  operation: DocumentOperation
): Promise<AuthorizationContext> {
  const result = await authorize(userId, documentId);

  if (result.level === "none" || !result.document) {
    throw new NotFoundError("Not found");
  }

  if (!hasRequiredLevel(result.level, operation)) {
    throw new ForbiddenError("Insufficient permission for this operation");
  }

  return {
    level: result.level,
    ...result.document,
  };
}

/**
 * Classifies why a caller received 404 NotFoundError for internal audit logging
 * ("expired" vs "no_grant") using the database clock. Never expose this to the client.
 */
export async function classifyNotFoundDenialReason(
  userId: string,
  documentId: string
): Promise<"expired" | "no_grant"> {
  const rows = await db
    .select({ id: shares.id })
    .from(shares)
    .innerJoin(documents, eq(shares.documentId, documents.id))
    .where(
      and(
        eq(shares.documentId, documentId),
        eq(shares.granteeId, userId),
        isNull(shares.revokedAt),
        isNotNull(shares.expiresAt),
        lte(shares.expiresAt, sql`now()`),
        isNull(documents.deletedAt)
      )
    )
    .limit(1);

  return rows.length > 0 ? "expired" : "no_grant";
}
