import { and, eq, isNull, ne, sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db, extractDbErrorDetails, withTransaction } from "@/db/client";
import { documents, folders } from "@/db/schema";
import { requireUser } from "@/lib/auth/current-user";
import { ConflictError, NotFoundError } from "@/lib/authz/errors";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { publishLiveEvent } from "@/lib/realtime/live-bus";
import { renameFolderSchema, uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, ctx: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    const folderId = uuidSchema.parse(id);
    const rawBody = await req.json();
    const body = renameFolderSchema.parse(rawBody);

    const [existing] = await db
      .select({
        id: folders.id,
        parentId: folders.parentId,
      })
      .from(folders)
      .where(
        and(
          eq(folders.id, folderId),
          eq(folders.ownerId, user.id),
          isNull(folders.deletedAt)
        )
      )
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Folder not found");
    }

    const [duplicate] = await db
      .select({ id: folders.id })
      .from(folders)
      .where(
        and(
          eq(folders.ownerId, user.id),
          existing.parentId
            ? eq(folders.parentId, existing.parentId)
            : isNull(folders.parentId),
          isNull(folders.deletedAt),
          ne(folders.id, folderId),
          sql`lower(${folders.name}) = lower(${body.name})`
        )
      )
      .limit(1);

    if (duplicate) {
      throw new ConflictError("A folder with this name already exists here");
    }

    let updated;
    try {
      [updated] = await db
        .update(folders)
        .set({
          name: body.name,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(folders.id, folderId),
            eq(folders.ownerId, user.id),
            isNull(folders.deletedAt)
          )
        )
        .returning({
          id: folders.id,
          parentId: folders.parentId,
          name: folders.name,
          createdAt: folders.createdAt,
          updatedAt: folders.updatedAt,
        });
    } catch (err) {
      const pgErr = extractDbErrorDetails(err);
      if (pgErr?.code === "23505") {
        throw new ConflictError("A folder with this name already exists here");
      }
      throw err;
    }

    if (!updated) {
      throw new NotFoundError("Folder not found");
    }

    publishLiveEvent({
      targetUserIds: [user.id],
      type: "folder:updated",
    });

    return jsonOk({ folder: updated });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    const folderId = uuidSchema.parse(id);

    await withTransaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: folders.id,
          parentId: folders.parentId,
        })
        .from(folders)
        .where(
          and(
            eq(folders.id, folderId),
            eq(folders.ownerId, user.id),
            isNull(folders.deletedAt)
          )
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundError("Folder not found");
      }

      const targetParentId = existing.parentId ?? null;
      const now = new Date();

      await Promise.all([
        tx
          .update(documents)
          .set({ folderId: targetParentId })
          .where(
            and(
              eq(documents.ownerId, user.id),
              eq(documents.folderId, folderId),
              isNull(documents.deletedAt)
            )
          ),
        tx
          .update(folders)
          .set({ parentId: targetParentId, updatedAt: now })
          .where(
            and(
              eq(folders.ownerId, user.id),
              eq(folders.parentId, folderId),
              isNull(folders.deletedAt)
            )
          ),
      ]);

      await tx
        .update(folders)
        .set({
          deletedAt: now,
          deletedBy: user.id,
          updatedAt: now,
        })
        .where(
          and(
            eq(folders.id, folderId),
            eq(folders.ownerId, user.id),
            isNull(folders.deletedAt)
          )
        );
    });

    publishLiveEvent({
      targetUserIds: [user.id],
      type: "folder:deleted",
    });
    publishLiveEvent({
      targetUserIds: [user.id],
      type: "document:updated",
    });

    return jsonOk({ deleted: true, id: folderId });
  } catch (err) {
    return handleRouteError(err);
  }
}
