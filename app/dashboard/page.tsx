import { and, count, eq, gt, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { documents, shares } from "@/db/schema";
import { LiveBadge } from "@/components/LiveBadge";
import { OverviewCards } from "@/components/OverviewCards";
import { requireUser } from "@/lib/auth/current-user";

export default async function DashboardOverviewPage() {
  const user = await requireUser();

  const [ownedCountRow] = await db
    .select({ value: count() })
    .from(documents)
    .where(and(eq(documents.ownerId, user.id), isNull(documents.deletedAt)));

  const [sharedCountRow] = await db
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
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-white">
            Security Vault Overview
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Signed in as <span className="text-slate-200">{user.email}</span> (
            {user.role}).
          </p>
        </div>
        <LiveBadge />
      </div>

      <OverviewCards
        initialOwnedCount={Number(ownedCountRow?.value ?? 0)}
        initialSharedCount={Number(sharedCountRow?.value ?? 0)}
        isAdmin={user.role === "admin"}
      />
    </div>
  );
}
