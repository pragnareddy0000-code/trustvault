import {
  and,
  count,
  desc,
  eq,
  gt,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import { db, withTransaction } from "@/db/client";
import {
  auditLog,
  documents,
  passwordChangeAttempts,
  profiles,
  shares,
} from "@/db/schema";
import { recordAudit } from "@/lib/audit/record";
import type { AuthenticatedUser } from "@/lib/auth/current-user";
import { auth } from "@/lib/auth/server";
import {
  BadRequestError,
  HttpError,
  NotFoundError,
  TooManyRequestsError,
  UnauthorizedError,
} from "@/lib/authz/errors";
import {
  changePasswordSchema,
  updateProfileNameSchema,
} from "@/lib/validation/schemas";
import { validateAndNormalizeAvatarDataUrl } from "./avatar-validation";

const MAX_FAILED_PASSWORD_ATTEMPTS = 5;

export interface SafeActivityItem {
  action: string;
  createdAt: string;
  documentTitle: string | null;
  summary: string;
}

export interface SafeSessionItem {
  id: string;
  device: string;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface AccountStats {
  ownedDocuments: number;
  sharedWithMe: number;
  activeSharesGiven: number;
  totalStorageBytes: number;
}

export function parseUserAgentSummary(ua?: string | null): string {
  if (!ua || typeof ua !== "string" || !ua.trim()) {
    return "Unknown device";
  }

  let browser = "Browser";
  if (ua.includes("Edg/")) browser = "Edge";
  else if (ua.includes("OPR/") || ua.includes("Opera")) browser = "Opera";
  else if (ua.includes("Firefox/")) browser = "Firefox";
  else if (ua.includes("Chrome/") || ua.includes("CriOS/")) browser = "Chrome";
  else if (ua.includes("Safari/")) browser = "Safari";
  else if (ua.includes("curl/")) browser = "cURL";

  let os = "Unknown OS";
  if (ua.includes("Windows")) os = "Windows";
  else if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";
  else if (ua.includes("Android")) os = "Android";
  else if (ua.includes("Mac OS X") || ua.includes("Macintosh")) os = "macOS";
  else if (ua.includes("Linux")) os = "Linux";

  return `${browser} on ${os}`;
}

export async function updateUserName(
  user: AuthenticatedUser,
  rawName: unknown
): Promise<{ name: string }> {
  const name = updateProfileNameSchema.parse(rawName);

  const authRes = await auth.updateUser({ name });
  if (authRes.error) {
    throw new HttpError(
      authRes.error.status || 400,
      "UPDATE_NAME_FAILED",
      authRes.error.message || "Failed to update profile name"
    );
  }

  await db
    .update(profiles)
    .set({
      name,
      updatedAt: new Date(),
    })
    .where(eq(profiles.id, user.id));

  return { name };
}

export async function changeUserPassword(
  user: AuthenticatedUser,
  rawInput: {
    currentPassword?: unknown;
    newPassword?: unknown;
    confirmPassword?: unknown;
  }
): Promise<{ changed: true; otherSessionsRevoked: boolean }> {
  const parsed = changePasswordSchema.parse({
    currentPassword: rawInput.currentPassword,
    newPassword: rawInput.newPassword,
    confirmPassword: rawInput.confirmPassword,
  });

  const [attemptRow] = await db
    .select({ total: count() })
    .from(passwordChangeAttempts)
    .where(
      and(
        eq(passwordChangeAttempts.userId, user.id),
        gt(
          passwordChangeAttempts.attemptedAt,
          sql`now() - interval '15 minutes'`
        )
      )
    );

  if (Number(attemptRow?.total ?? 0) >= MAX_FAILED_PASSWORD_ATTEMPTS) {
    throw new TooManyRequestsError("Too many attempts, try later");
  }

  const authRes = await auth.changePassword({
    currentPassword: parsed.currentPassword,
    newPassword: parsed.newPassword,
    revokeOtherSessions: true,
  });

  if (authRes.error) {
    await db.insert(passwordChangeAttempts).values({
      userId: user.id,
    });
    throw new UnauthorizedError("Current password is incorrect");
  }

  const otherSessionsRevoked = true;
  await withTransaction(async (tx) => {
    await recordAudit(tx, {
      actorId: user.id,
      actorEmail: user.email,
      action: "password_changed",
      metadata: {
        otherSessionsRevoked,
      },
    });
  });

  return {
    changed: true,
    otherSessionsRevoked,
  };
}

export async function getAccountStats(userId: string): Promise<AccountStats> {
  const [[ownedRow], [sharedWithMeRow], [activeGivenRow]] = await Promise.all([
    db
      .select({
        totalDocs: count(),
        totalBytes: sql<string>`COALESCE(SUM(${documents.sizeBytes}), 0)::text`,
      })
      .from(documents)
      .where(and(eq(documents.ownerId, userId), isNull(documents.deletedAt))),

    db
      .select({ value: count() })
      .from(shares)
      .innerJoin(documents, eq(shares.documentId, documents.id))
      .where(
        and(
          eq(shares.granteeId, userId),
          isNull(shares.revokedAt),
          or(isNull(shares.expiresAt), gt(shares.expiresAt, sql`now()`)),
          isNull(documents.deletedAt)
        )
      ),

    db
      .select({ value: count() })
      .from(shares)
      .innerJoin(documents, eq(shares.documentId, documents.id))
      .where(
        and(
          eq(documents.ownerId, userId),
          isNull(shares.revokedAt),
          or(isNull(shares.expiresAt), gt(shares.expiresAt, sql`now()`)),
          isNull(documents.deletedAt)
        )
      ),
  ]);

  return {
    ownedDocuments: Number(ownedRow?.totalDocs ?? 0),
    sharedWithMe: Number(sharedWithMeRow?.value ?? 0),
    activeSharesGiven: Number(activeGivenRow?.value ?? 0),
    totalStorageBytes: Number(ownedRow?.totalBytes ?? 0),
  };
}

export async function getLastLoginBeforeCurrent(
  userId: string
): Promise<string | null> {
  const rows = await db
    .select({
      createdAt: auditLog.createdAt,
    })
    .from(auditLog)
    .where(and(eq(auditLog.actorId, userId), eq(auditLog.action, "login")))
    .orderBy(desc(auditLog.seq))
    .limit(2);

  if (rows.length < 2) {
    return null;
  }

  return rows[1].createdAt.toISOString();
}

function summarizeSafeActivity(
  action: string,
  metadata: Record<string, unknown>,
  isOwner: boolean
): string {
  const grantee =
    typeof metadata.granteeEmail === "string"
      ? metadata.granteeEmail
      : typeof metadata.grantee === "string"
        ? metadata.grantee
        : null;

  switch (action) {
    case "upload":
      return "Uploaded a private document";
    case "view":
      return "Viewed document";
    case "download":
      return "Downloaded document";
    case "delete":
      return "Deleted document";
    case "share": {
      const perm =
        typeof metadata.permission === "string"
          ? ` (${metadata.permission})`
          : "";
      if (isOwner && grantee) {
        return metadata.change === "updated"
          ? `Updated share for ${grantee}${perm}`
          : `Shared with ${grantee}${perm}`;
      }
      return "Shared with another user";
    }
    case "revoke":
      if (isOwner && grantee) {
        return `Revoked access for ${grantee}`;
      }
      return "Revoked access for another user";
    case "access_denied":
      return "Access denied";
    case "login":
      return "Signed in";
    case "logout":
      return "Signed out";
    case "login_failed":
      return "Failed sign-in attempt";
    case "password_changed":
      return metadata.otherSessionsRevoked
        ? "Changed password and signed out other devices"
        : "Changed password";
    case "sessions_revoked": {
      const scope = metadata.scope;
      return scope === "all_others"
        ? "Signed out all other devices"
        : "Signed out a device session";
    }
    case "audit_repaired":
      return "Repaired audit integrity chain";
    default:
      return "Account activity";
  }
}

export async function getMyRecentActivity(
  user: AuthenticatedUser,
  limit = 10
): Promise<SafeActivityItem[]> {
  const safeLimit = Math.max(1, Math.min(limit, 50));

  const rows = await db
    .select({
      action: auditLog.action,
      createdAt: auditLog.createdAt,
      documentId: auditLog.documentId,
      metadata: auditLog.metadata,
      docId: documents.id,
      docTitle: documents.title,
      docOwnerId: documents.ownerId,
      docDeletedAt: documents.deletedAt,
      activeShareId: shares.id,
    })
    .from(auditLog)
    .leftJoin(documents, eq(auditLog.documentId, documents.id))
    .leftJoin(
      shares,
      and(
        eq(shares.documentId, auditLog.documentId),
        eq(shares.granteeId, user.id),
        isNull(shares.revokedAt),
        or(isNull(shares.expiresAt), gt(shares.expiresAt, sql`now()`))
      )
    )
    .where(eq(auditLog.actorId, user.id))
    .orderBy(desc(auditLog.seq))
    .limit(safeLimit);

  return rows.map((row) => {
    const isOwner = row.docOwnerId === user.id;
    let documentTitle: string | null = null;

    if (row.documentId !== null) {
      if (!row.docId || row.docDeletedAt !== null) {
        documentTitle = "(deleted document)";
      } else if (isOwner || user.role === "admin" || row.activeShareId !== null) {
        documentTitle = row.docTitle;
      } else {
        documentTitle = "(not available)";
      }
    }

    return {
      action: row.action,
      createdAt: row.createdAt.toISOString(),
      documentTitle,
      summary: summarizeSafeActivity(
        row.action,
        row.metadata ?? {},
        isOwner
      ),
    };
  });
}

interface RawSessionRecord {
  id: string;
  token: string;
  userAgent?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  expiresAt: Date | string;
}

function normalizeSessionDate(val: Date | string): string {
  return val instanceof Date ? val.toISOString() : new Date(val).toISOString();
}

async function fetchUpstreamSessions(): Promise<RawSessionRecord[]> {
  const res = await auth.listSessions();
  if (res.error) {
    throw new HttpError(
      res.error.status || 502,
      "SESSION_LIST_FAILED",
      res.error.message || "Could not load active sessions"
    );
  }
  const rows = Array.isArray(res.data) ? (res.data as RawSessionRecord[]) : [];
  return rows;
}

export async function listUserSessions(
  currentSessionId: string | null
): Promise<SafeSessionItem[]> {
  const rows = await fetchUpstreamSessions();

  return rows
    .map((s) => ({
      id: s.id,
      device: parseUserAgentSummary(s.userAgent),
      createdAt: normalizeSessionDate(s.createdAt),
      updatedAt: normalizeSessionDate(s.updatedAt),
      expiresAt: normalizeSessionDate(s.expiresAt),
      isCurrent: Boolean(currentSessionId && s.id === currentSessionId),
    }))
    .sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
}

export async function revokeOneOtherSession(
  user: AuthenticatedUser,
  sessionId: string
): Promise<{ revoked: true }> {
  const trimmed = sessionId.trim();
  if (!trimmed) {
    throw new BadRequestError("Session id is required");
  }

  if (user.sessionId && trimmed === user.sessionId) {
    throw new BadRequestError(
      "Current session cannot be revoked here; use Sign out instead"
    );
  }

  const sessions = await fetchUpstreamSessions();
  const target = sessions.find((s) => s.id === trimmed);
  if (!target) {
    throw new NotFoundError("Session not found");
  }

  if (user.sessionId && target.id === user.sessionId) {
    throw new BadRequestError(
      "Current session cannot be revoked here; use Sign out instead"
    );
  }

  const res = await auth.revokeSession({ token: target.token });
  if (res.error) {
    throw new HttpError(
      res.error.status || 400,
      "REVOKE_SESSION_FAILED",
      res.error.message || "Failed to revoke session"
    );
  }

  await withTransaction(async (tx) => {
    await recordAudit(tx, {
      actorId: user.id,
      actorEmail: user.email,
      action: "sessions_revoked",
      metadata: {
        scope: "one",
        count: 1,
      },
    });
  });

  return { revoked: true };
}

export async function revokeAllOtherSessions(
  user: AuthenticatedUser
): Promise<{ revoked: true; count: number }> {
  const sessions = await fetchUpstreamSessions();
  const otherCount = sessions.filter(
    (s) => !user.sessionId || s.id !== user.sessionId
  ).length;

  const res = await auth.revokeOtherSessions();
  if (res.error) {
    throw new HttpError(
      res.error.status || 400,
      "REVOKE_SESSIONS_FAILED",
      res.error.message || "Failed to sign out other devices"
    );
  }

  await withTransaction(async (tx) => {
    await recordAudit(tx, {
      actorId: user.id,
      actorEmail: user.email,
      action: "sessions_revoked",
      metadata: {
        scope: "all_others",
        count: otherCount,
      },
    });
  });

  return { revoked: true, count: otherCount };
}

export async function getUserAvatar(userId: string): Promise<string | null> {
  const rows = await db
    .select({ avatarDataUrl: profiles.avatarDataUrl })
    .from(profiles)
    .where(eq(profiles.id, userId))
    .limit(1);
  return rows[0]?.avatarDataUrl ?? null;
}

export async function updateUserAvatar(
  userId: string,
  rawAvatarDataUrl: unknown
): Promise<{ avatarUrl: string }> {
  const normalized = validateAndNormalizeAvatarDataUrl(rawAvatarDataUrl);

  const updated = await db
    .update(profiles)
    .set({
      avatarDataUrl: normalized,
      updatedAt: new Date(),
    })
    .where(eq(profiles.id, userId))
    .returning({ avatarDataUrl: profiles.avatarDataUrl });

  if (updated.length === 0) {
    throw new NotFoundError("Profile not found");
  }

  return { avatarUrl: updated[0].avatarDataUrl ?? normalized };
}

export async function removeUserAvatarDb(
  userId: string
): Promise<{ avatarUrl: null }> {
  await db
    .update(profiles)
    .set({
      avatarDataUrl: null,
      updatedAt: new Date(),
    })
    .where(eq(profiles.id, userId));

  return { avatarUrl: null };
}
