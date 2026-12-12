import { Suspense } from "react";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { documents } from "@/db/schema";
import { AuditTrailView } from "@/components/AuditTrailView";
import { requireUser } from "@/lib/auth/current-user";
import { parseUuid } from "@/lib/utils/ids";
import { auditSummaryRangeSchema } from "@/lib/validation/schemas";

function AuditPageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-16 animate-pulse rounded-2xl bg-[#F3F4F6]" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-28 animate-pulse rounded-2xl bg-[#F3F4F6]"
          />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-2xl bg-[#F3F4F6]" />
    </div>
  );
}

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{
    documentId?: string;
    range?: string;
  }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const initialDocumentId = parseUuid(params.documentId) ?? undefined;
  const parsedRange = auditSummaryRangeSchema.safeParse(params.range);
  const isAdmin = user.role === "admin";

  const ownedDocs = await db
    .select({
      id: documents.id,
      title: documents.title,
    })
    .from(documents)
    .where(
      isAdmin
        ? isNull(documents.deletedAt)
        : and(eq(documents.ownerId, user.id), isNull(documents.deletedAt))
    )
    .orderBy(desc(documents.createdAt));

  return (
    <Suspense fallback={<AuditPageSkeleton />}>
      <AuditTrailView
        isAdmin={isAdmin}
        currentUserEmail={user.email}
        ownedDocs={ownedDocs}
        initialDocumentId={initialDocumentId}
        initialRange={parsedRange.success ? parsedRange.data : "30d"}
      />
    </Suspense>
  );
}
