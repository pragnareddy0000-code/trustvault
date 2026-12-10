import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { documents } from "@/db/schema";
import { AuditTrailView } from "@/components/AuditTrailView";
import { requireUser } from "@/lib/auth/current-user";
import { parseUuid } from "@/lib/utils/ids";
import {
  auditSummaryRangeSchema,
  auditSummaryTabSchema,
} from "@/lib/validation/schemas";

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{
    documentId?: string;
    tab?: string;
    range?: string;
  }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const initialDocumentId = parseUuid(params.documentId) ?? undefined;
  const parsedTab = auditSummaryTabSchema.safeParse(params.tab);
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
    <AuditTrailView
      isAdmin={isAdmin}
      currentUserEmail={user.email}
      ownedDocs={ownedDocs}
      initialDocumentId={initialDocumentId}
      initialTab={parsedTab.success ? parsedTab.data : "authorized"}
      initialRange={parsedRange.success ? parsedRange.data : "30d"}
    />
  );
}
