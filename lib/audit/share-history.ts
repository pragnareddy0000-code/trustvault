import {
  and,
  desc,
  eq,
  isNotNull,
  isNull,
  lte,
  sql,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db/client";
import { documents, profiles, shares } from "@/db/schema";

export interface ExpiredShareTimelineItem {
  id: string;
  documentId: string;
  documentTitle: string;
  granteeId: string;
  granteeEmail: string;
  grantedByEmail: string | null;
  permission: string;
  expiresAt: Date;
}

/**
 * Fetches naturally expired (non-revoked) share grants using the Postgres DB
 * clock (`now()`) so the Audit UI can mix expiry milestones chronologically
 * alongside append-only audit_log entries without mutating the audit hash chain.
 */
export async function fetchExpiredSharesForAudit(options: {
  ownerId?: string;
  documentId?: string;
  limit?: number;
}): Promise<ExpiredShareTimelineItem[]> {
  const granteeProfiles = alias(profiles, "grantee_profiles");
  const grantorProfiles = alias(profiles, "grantor_profiles");

  const conditions: SQL[] = [
    isNull(shares.revokedAt),
    isNotNull(shares.expiresAt),
    lte(shares.expiresAt, sql`now()`),
    isNull(documents.deletedAt),
  ];

  if (options.ownerId) {
    conditions.push(eq(documents.ownerId, options.ownerId));
  }
  if (options.documentId) {
    conditions.push(eq(shares.documentId, options.documentId));
  }

  const rows = await db
    .select({
      id: shares.id,
      documentId: shares.documentId,
      documentTitle: documents.title,
      granteeId: shares.granteeId,
      granteeEmail: granteeProfiles.email,
      grantedByEmail: grantorProfiles.email,
      permission: shares.permission,
      expiresAt: shares.expiresAt,
    })
    .from(shares)
    .innerJoin(documents, eq(shares.documentId, documents.id))
    .innerJoin(granteeProfiles, eq(shares.granteeId, granteeProfiles.id))
    .leftJoin(grantorProfiles, eq(shares.grantedBy, grantorProfiles.id))
    .where(and(...conditions))
    .orderBy(desc(shares.expiresAt))
    .limit(options.limit ?? 50);

  return rows
    .filter((r): r is typeof r & { expiresAt: Date } => r.expiresAt !== null)
    .map((r) => ({
      id: r.id,
      documentId: r.documentId,
      documentTitle: r.documentTitle,
      granteeId: r.granteeId,
      granteeEmail: r.granteeEmail,
      grantedByEmail: r.grantedByEmail ?? null,
      permission: r.permission,
      expiresAt: r.expiresAt,
    }));
}
