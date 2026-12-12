import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db, extractDbErrorDetails } from "@/db/client";
import { documents, folders } from "@/db/schema";
import { requireUser } from "@/lib/auth/current-user";
import { ConflictError, NotFoundError } from "@/lib/authz/errors";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { publishLiveEvent } from "@/lib/realtime/live-bus";
import { createFolderSchema } from "@/lib/validation/schemas";

export async function GET() {
  try {
    const user = await requireUser();

    const [folderRows, countRows] = await Promise.all([
      db
        .select({
          id: folders.id,
          parentId: folders.parentId,
          name: folders.name,
          createdAt: folders.createdAt,
          updatedAt: folders.updatedAt,
        })
        .from(folders)
        .where(and(eq(folders.ownerId, user.id), isNull(folders.deletedAt)))
        .orderBy(desc(folders.createdAt)),
      db
        .select({
          folderId: documents.folderId,
          count: sql<number>`count(*)::int`,
        })
        .from(documents)
        .where(
          and(
            eq(documents.ownerId, user.id),
            isNull(documents.deletedAt),
            isNotNull(documents.folderId)
          )
        )
        .groupBy(documents.folderId),
    ]);

    const countByFolder = new Map<string, number>();
    for (const row of countRows) {
      if (row.folderId) {
        countByFolder.set(row.folderId, Number(row.count) || 0);
      }
    }

    const enriched = folderRows.map((folder) => ({
      ...folder,
      documentCount: countByFolder.get(folder.id) ?? 0,
    }));

    return jsonOk({ folders: enriched });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const rawBody = await req.json();
    const body = createFolderSchema.parse(rawBody);
    const parentId = body.parentId ?? null;

    const [parentRows, duplicateRows] = await Promise.all([
      parentId
        ? db
            .select({ id: folders.id })
            .from(folders)
            .where(
              and(
                eq(folders.id, parentId),
                eq(folders.ownerId, user.id),
                isNull(folders.deletedAt)
              )
            )
            .limit(1)
        : Promise.resolve(null),
      db
        .select({ id: folders.id })
        .from(folders)
        .where(
          and(
            eq(folders.ownerId, user.id),
            parentId ? eq(folders.parentId, parentId) : isNull(folders.parentId),
            isNull(folders.deletedAt),
            sql`lower(${folders.name}) = lower(${body.name})`
          )
        )
        .limit(1),
    ]);

    if (parentId && (!parentRows || parentRows.length === 0)) {
      throw new NotFoundError("Parent folder not found");
    }

    if (duplicateRows.length > 0) {
      throw new ConflictError("A folder with this name already exists here");
    }

    let inserted;
    try {
      [inserted] = await db
        .insert(folders)
        .values({
          ownerId: user.id,
          parentId,
          name: body.name,
        })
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

    publishLiveEvent({
      targetUserIds: [user.id],
      type: "folder:created",
    });

    return jsonOk(
      {
        folder: {
          ...inserted,
          documentCount: 0,
        },
      },
      201
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
