import { and, count, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { documents, shares } from "@/db/schema";
import {
  OverviewCards,
  type OverviewRecentDoc,
} from "@/components/OverviewCards";
import { requireUser } from "@/lib/auth/current-user";
import { getAccountStats, getMyRecentActivity } from "@/lib/profile/service";

export const dynamic = "force-dynamic";

export default async function DashboardOverviewPage() {
  const user = await requireUser();

  const [stats, activity, recentDocRows] = await Promise.all([
    getAccountStats(user.id),
    getMyRecentActivity(user, 50),
    db
      .select({
        id: documents.id,
        title: documents.title,
        originalFilename: documents.originalFilename,
        mimeType: documents.mimeType,
        sizeBytes: documents.sizeBytes,
        createdAt: documents.createdAt,
      })
      .from(documents)
      .where(and(eq(documents.ownerId, user.id), isNull(documents.deletedAt)))
      .orderBy(desc(documents.createdAt))
      .limit(6),
  ]);

  const docIds = recentDocRows.map((d) => d.id);
  const shareCountMap = new Map<string, number>();

  if (docIds.length > 0) {
    const shareCounts = await db
      .select({
        documentId: shares.documentId,
        cnt: count(),
      })
      .from(shares)
      .where(
        and(
          inArray(shares.documentId, docIds),
          isNull(shares.revokedAt),
          or(isNull(shares.expiresAt), gt(shares.expiresAt, sql`now()`))
        )
      )
      .groupBy(shares.documentId);

    for (const row of shareCounts) {
      shareCountMap.set(row.documentId, Number(row.cnt ?? 0));
    }
  }

  const initialRecentDocs: OverviewRecentDoc[] = recentDocRows.map((d) => ({
    id: d.id,
    title: d.title,
    originalFilename: d.originalFilename,
    mimeType: d.mimeType,
    sizeBytes: d.sizeBytes,
    createdAt: d.createdAt.toISOString(),
    activeShareCount: shareCountMap.get(d.id) ?? 0,
  }));

  return (
    <OverviewCards
      initialStats={stats}
      initialRecentDocs={initialRecentDocs}
      initialActivity={activity}
      isAdmin={user.role === "admin"}
    />
  );
}
