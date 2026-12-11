import { eq } from "drizzle-orm";
import { db, withTransaction } from "@/db/client";
import { profiles, sessionSeen } from "@/db/schema";
import { recordAudit } from "@/lib/audit/record";
import { ForbiddenError, UnauthorizedError } from "@/lib/authz/errors";
import { auth } from "./server";

export type UserRole = "user" | "admin";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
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

    if (input.sessionId && input.recordLoginAudit !== false) {
      const inserted = await tx
        .insert(sessionSeen)
        .values({
          sessionId: input.sessionId,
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
            sessionId: input.sessionId,
            source: input.source ?? "session",
          },
        });
      }
    }

    return role;
  });
}

/**
 * Resolves the current authenticated user from the server session and reads
 * their authoritative role from `profiles.role` in Postgres.
 * Throws UnauthorizedError (401) if no valid session exists.
 */
export async function requireUser(options?: {
  recordLoginAudit?: boolean;
}): Promise<AuthenticatedUser> {
  const shouldAuditLogin = options?.recordLoginAudit !== false;
  // Bypass @neon/auth's local 300s cookie cache so revoked sessions fail immediately.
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

  const existing = await db
    .select({ role: profiles.role, name: profiles.name })
    .from(profiles)
    .where(eq(profiles.id, userId))
    .limit(1);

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
    if (shouldAuditLogin && sessionId) {
      const seen = await db
        .select({ sessionId: sessionSeen.sessionId })
        .from(sessionSeen)
        .where(eq(sessionSeen.sessionId, sessionId))
        .limit(1);
      if (seen.length === 0) {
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
  }

  return {
    id: userId,
    email,
    name: existing[0]?.name ?? name,
    role,
    sessionId,
    emailVerified: Boolean(data.user.emailVerified),
  };
}

