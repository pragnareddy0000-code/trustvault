import type { NextRequest } from "next/server";
import { withTransaction } from "@/db/client";
import {
  recordAudit,
  recordDocumentDenialIfApplicable,
} from "@/lib/audit/record";
import { requireUser } from "@/lib/auth/current-user";
import { requireDocumentAccess } from "@/lib/authz/authorize";
import { buildFileStreamHeaders } from "@/lib/http/headers";
import { handleRouteError } from "@/lib/http/respond";
import { publishLiveEvent } from "@/lib/realtime/live-bus";
import { getDocumentObjectStream } from "@/lib/storage/files";
import { uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteContext) {
  let currentUser: Awaited<ReturnType<typeof requireUser>> | null = null;
  let parsedDocId: string | null = null;

  try {
    currentUser = await requireUser();
    const { id } = await ctx.params;
    parsedDocId = uuidSchema.parse(id);

    const access = await requireDocumentAccess(
      currentUser.id,
      parsedDocId,
      "download"
    );

    const { stream, contentLength } = await getDocumentObjectStream(
      access.objectKey
    );

    await withTransaction(async (tx) => {
      await recordAudit(tx, {
        actorId: currentUser!.id,
        actorEmail: currentUser!.email,
        action: "download",
        documentId: parsedDocId!,
        metadata: {
          permission: access.level,
          mimeType: access.mimeType,
        },
      });
    });

    publishLiveEvent({
      targetUserIds: [access.ownerId],
      includeAdmins: true,
      type: "audit:created",
      documentId: parsedDocId,
    });

    const headers = buildFileStreamHeaders({
      disposition: "attachment",
      filename: access.originalFilename,
      mimeType: access.mimeType,
      sizeBytes: contentLength ?? access.sizeBytes,
    });

    return new Response(stream, { status: 200, headers });
  } catch (err) {
    await recordDocumentDenialIfApplicable(
      err,
      currentUser,
      parsedDocId,
      "download"
    );
    return handleRouteError(err);
  }
}

