import { cache } from "react";
import { cookies } from "next/headers";
import {
  NEON_AUTH_SESSION_COOKIE_NAME,
  NEON_AUTH_SESSION_DATA_COOKIE_NAME,
  validateSessionData,
} from "@neon/auth/server";
import { and, eq } from "drizzle-orm";
import { db, getPool, withTransaction } from "@/db/client";
import { profiles, sessionSeen } from "@/db/schema";
import { recordAudit } from "@/lib/audit/record";
import { ForbiddenError, UnauthorizedError } from "@/lib/authz/errors";
import { auth } from "./server";

export type UserRole = "user" | "admin";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  avatarUrl?: string | null;
  role: UserRole;
  sessionId: string | null;
  emailVerified?: boolean;
}

interface SessionShape {
  user?: {
    id?: string;
    email?: string;
    name?: string | null;
    emailVerified?: boolean;
  };
  session?: {
    id?: string;
    token?: string;
  };
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolves a Neon Auth session token to its canonical `neon_auth.session.id`
 * UUID so `session_seen` deduplicates login audit entries consistently across
 * server actions, API auth routes, and `requireUser()`.
 */
export async function resolveSessionIdByToken(
  tokenOrId: string | null | undefined
): Promise<string | null> {
  if (!tokenOrId) return null;
  if (UUID_RE.test(tokenOrId)) return tokenOrId;
  try {
    const res = await getPool().query<{ id: string }>(
      `SELECT id::text AS id
         FROM neon_auth.session
        WHERE token = $1
        LIMIT 1`,
      [tokenOrId]
    );
    return res.rows[0]?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Upserts a profile row for a verified Neon Auth user without overwriting role,
 * and records a `login` audit entry the first time a session id is observed.
 */
export async function syncProfileAndAuditLogin(input: {
  id: string;
  email: string;
  name?: string | null;
  sessionId?: string | null;
  source?: string;
  recordLoginAudit?: boolean;
}): Promise<UserRole> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const canonicalSessionId = input.sessionId
    ? (await resolveSessionIdByToken(input.sessionId)) ?? input.sessionId
    : null;

  return withTransaction(async (tx) => {
    const existing = await tx
      .select({
        id: profiles.id,
        role: profiles.role,
        email: profiles.email,
        name: profiles.name,
      })
      .from(profiles)
      .where(eq(profiles.id, input.id))
      .limit(1);

    let role: UserRole = "user";
    const nextName = input.name ?? null;

    try {
      if (existing.length === 0) {
        await tx
          .insert(profiles)
          .values({
            id: input.id,
            email: normalizedEmail,
            name: nextName,
            role: "user",
          })
          .onConflictDoUpdate({
            target: profiles.id,
            set: {
              email: normalizedEmail,
              name: nextName,
              updatedAt: new Date(),
            },
          });
      } else {
        role = existing[0].role === "admin" ? "admin" : "user";
        if (
          existing[0].email !== normalizedEmail ||
          existing[0].name !== nextName
        ) {
          await tx
            .update(profiles)
            .set({
              email: normalizedEmail,
              name: nextName,
              updatedAt: new Date(),
            })
            .where(eq(profiles.id, input.id));
        }
      }
    } catch (err) {
      const cause = (err as { cause?: unknown })?.cause;
      console.error("[TrustVault] Profile sync failed:", cause ?? err);
      throw err;
    }

    if (canonicalSessionId && input.recordLoginAudit !== false) {
      const inserted = await tx
        .insert(sessionSeen)
        .values({
          sessionId: canonicalSessionId,
          userId: input.id,
        })
        .onConflictDoNothing()
        .returning({ sessionId: sessionSeen.sessionId });

      if (inserted.length > 0) {
        await recordAudit(tx, {
          actorId: input.id,
          actorEmail: normalizedEmail,
          action: "login",
          metadata: {
            sessionId: canonicalSessionId,
            source: input.source ?? "session",
          },
        });
      }
    }

    return role;
  });
}

interface FastSessionQueryRow {
  session_id: string;
  user_id: string;
  email: string;
  auth_name: string | null;
  email_verified: boolean;
  profile_role: string | null;
  profile_name: string | null;
  profile_avatar_url: string | null;
  is_session_seen: boolean;
}

async function resolveFastCookieDbSession(
  shouldAuditLogin: boolean
): Promise<AuthenticatedUser | null> {
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;
  if (!secret) return null;

  let sessionDataCookie: string | undefined;
  let sessionTokenCookie: string | undefined;
  try {
    const cookieStore = await cookies();
    sessionDataCookie = cookieStore.get(
      NEON_AUTH_SESSION_DATA_COOKIE_NAME
    )?.value;
    sessionTokenCookie = cookieStore.get(NEON_AUTH_SESSION_COOKIE_NAME)?.value;
  } catch {
    // Outside a Next.js request context (e.g. unit tests)
    return null;
  }

  if (!sessionDataCookie || !sessionTokenCookie) {
    return null;
  }

  const verified = await validateSessionData(sessionDataCookie, secret);
  const payload = verified.valid ? verified.payload : null;
  const sessionId =
    payload &&
    typeof payload === "object" &&
    "session" in payload &&
    payload.session &&
    typeof payload.session === "object" &&
    "id" in payload.session &&
    typeof payload.session.id === "string"
      ? payload.session.id
      : null;

  if (!sessionId) {
    return null;
  }

  let row: FastSessionQueryRow | undefined;
  try {
    const res = await getPool().query<FastSessionQueryRow>(
      `SELECT
         s.id::text AS session_id,
         u.id::text AS user_id,
         lower(u.email) AS email,
         u.name AS auth_name,
         u."emailVerified" AS email_verified,
         p.role AS profile_role,
         p.name AS profile_name,
         p.avatar_data_url AS profile_avatar_url,
         (ss.session_id IS NOT NULL) AS is_session_seen
       FROM neon_auth.session s
       JOIN neon_auth."user" u ON u.id = s."userId"
       LEFT JOIN profiles p ON p.id = u.id::text
       LEFT JOIN session_seen ss ON ss.session_id = s.id::text
       WHERE s.id::text = $1
         AND s."expiresAt" > now()
       LIMIT 1`,
      [sessionId]
    );
    row = res.rows[0];
  } catch {
    // Fall back to Neon Auth HTTP session validation if direct neon_auth schema lookup is unavailable
    return null;
  }

  if (!row) {
    throw new UnauthorizedError("Authentication required");
  }

  if (row.email_verified === false) {
    throw new ForbiddenError(
      "EMAIL_NOT_VERIFIED: Please verify your email address with the OTP sent to your inbox."
    );
  }

  let role: UserRole;
  if (!row.profile_role) {
    role = await syncProfileAndAuditLogin({
      id: row.user_id,
      email: row.email,
      name: row.auth_name,
      sessionId: row.session_id,
      source: "auto_sync",
      recordLoginAudit: shouldAuditLogin,
    });
  } else {
    role = row.profile_role === "admin" ? "admin" : "user";
    if (shouldAuditLogin && !row.is_session_seen) {
      await syncProfileAndAuditLogin({
        id: row.user_id,
        email: row.email,
        name: row.auth_name,
        sessionId: row.session_id,
        source: "session_seen",
        recordLoginAudit: true,
      });
    }
  }

  return {
    id: row.user_id,
    email: row.email,
    name: row.profile_name ?? row.auth_name ?? null,
    avatarUrl: row.profile_avatar_url ?? null,
    role,
    sessionId: row.session_id,
    emailVerified: Boolean(row.email_verified),
  };
}

async function resolveRequireUser(
  shouldAuditLogin: boolean
): Promise<AuthenticatedUser> {
  const fastUser = await resolveFastCookieDbSession(shouldAuditLogin);
  if (fastUser) {
    return fastUser;
  }

  // Fallback: bypass @neon/auth's local cookie cache so revoked sessions fail immediately.
  const result = await auth.getSession({
    query: { disableCookieCache: "true" as unknown as boolean },
  });
  const data = (result as { data?: SessionShape | null; error?: unknown })?.data;

  if (!data?.user?.id || !data.user.email) {
    throw new UnauthorizedError("Authentication required");
  }

  if (data.user.emailVerified === false) {
    throw new ForbiddenError(
      "EMAIL_NOT_VERIFIED: Please verify your email address with the OTP sent to your inbox."
    );
  }

  const userId = data.user.id;
  const email = data.user.email.trim().toLowerCase();
  const name = data.user.name ?? null;
  const sessionId = data.session?.id ?? data.session?.token ?? null;

  const existing = sessionId
    ? await db
        .select({
          role: profiles.role,
          name: profiles.name,
          avatarUrl: profiles.avatarDataUrl,
          seenSessionId: sessionSeen.sessionId,
        })
        .from(profiles)
        .leftJoin(
          sessionSeen,
          and(
            eq(sessionSeen.sessionId, sessionId),
            eq(sessionSeen.userId, profiles.id)
          )
        )
        .where(eq(profiles.id, userId))
        .limit(1)
    : await db
        .select({
          role: profiles.role,
          name: profiles.name,
          avatarUrl: profiles.avatarDataUrl,
        })
        .from(profiles)
        .where(eq(profiles.id, userId))
        .limit(1)
        .then((rows) =>
          rows.map((r) => ({ ...r, seenSessionId: null as string | null }))
        );

  let role: UserRole;

  if (existing.length === 0) {
    role = await syncProfileAndAuditLogin({
      id: userId,
      email,
      name,
      sessionId,
      source: "auto_sync",
      recordLoginAudit: shouldAuditLogin,
    });
  } else {
    role = existing[0].role === "admin" ? "admin" : "user";
    if (shouldAuditLogin && sessionId && !existing[0].seenSessionId) {
      await syncProfileAndAuditLogin({
        id: userId,
        email,
        name,
        sessionId,
        source: "session_seen",
        recordLoginAudit: true,
      });
    }
  }

  return {
    id: userId,
    email,
    name: existing[0]?.name ?? name,
    avatarUrl: existing[0]?.avatarUrl ?? null,
    role,
    sessionId,
    emailVerified: Boolean(data.user.emailVerified),
  };
}

const requireUserCached = cache(() => resolveRequireUser(true));

/**
 * Resolves the current authenticated user from the server session and reads
 * their authoritative role from `profiles.role` in Postgres.
 * Throws UnauthorizedError (401) if no valid session exists.
 */
export async function requireUser(options?: {
  recordLoginAudit?: boolean;
}): Promise<AuthenticatedUser> {
  if (options?.recordLoginAudit === false) {
    return resolveRequireUser(false);
  }
  return requireUserCached();
}

