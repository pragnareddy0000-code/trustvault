import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db/client";
import { pendingSignups } from "@/db/schema";
import { resolveAppOrigin } from "@/lib/auth/origin";

export const PENDING_SIGNUP_COOKIE = "tv_signup_state";
const PENDING_TTL_MS = 30 * 60 * 1000;

export interface PendingSignupPayload {
  email: string;
  name: string;
  tempPassword: string;
  verified: boolean;
  exp: number;
}

function getEncryptionKey(): Buffer {
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("NEON_AUTH_COOKIE_SECRET must be set");
  }
  return crypto
    .createHash("sha256")
    .update(`trustvault-pending-signup:${secret}`)
    .digest();
}

export function generateTempPassword(): string {
  return `${crypto.randomBytes(24).toString("base64url")}Aa1!`;
}

export function encryptPendingPayload(payload: PendingSignupPayload): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptPendingPayload(
  token: string
): PendingSignupPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const data = Buffer.from(dataB64, "base64url");
    if (iv.length !== 12 || tag.length !== 16) return null;

    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      getEncryptionKey(),
      iv
    );
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    const parsed = JSON.parse(
      decrypted.toString("utf8")
    ) as PendingSignupPayload;

    if (
      !parsed ||
      typeof parsed.email !== "string" ||
      typeof parsed.name !== "string" ||
      typeof parsed.tempPassword !== "string" ||
      typeof parsed.verified !== "boolean" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    if (parsed.exp <= Date.now()) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

function isUndefinedTableError(err: unknown): boolean {
  const code = (err as { code?: string; cause?: { code?: string } } | null)
    ?.code ??
    (err as { cause?: { code?: string } } | null)?.cause?.code;
  return code === "42P01";
}

export async function savePendingSignupState(
  input: Omit<PendingSignupPayload, "exp">
): Promise<void> {
  const exp = Date.now() + PENDING_TTL_MS;
  const payload: PendingSignupPayload = {
    ...input,
    email: input.email.trim().toLowerCase(),
    exp,
  };
  const sealed = encryptPendingPayload(payload);

  const cookieStore = await cookies();
  cookieStore.set(PENDING_SIGNUP_COOKIE, sealed, {
    httpOnly: true,
    sameSite: "lax",
    path: "/auth",
    secure: process.env.NODE_ENV === "production",
    maxAge: Math.floor(PENDING_TTL_MS / 1000),
  });

  try {
    await db
      .insert(pendingSignups)
      .values({
        email: payload.email,
        encryptedPayload: sealed,
        expiresAt: new Date(exp),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: pendingSignups.email,
        set: {
          encryptedPayload: sealed,
          expiresAt: new Date(exp),
          updatedAt: new Date(),
        },
      });
  } catch (err) {
    if (!isUndefinedTableError(err)) {
      console.warn("[TrustVault] Failed to persist pending_signups row:", err);
    }
  }
}

export async function loadPendingSignupState(
  email: string
): Promise<PendingSignupPayload | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const cookieStore = await cookies();
  const cookieVal = cookieStore.get(PENDING_SIGNUP_COOKIE)?.value;
  if (cookieVal) {
    const decoded = decryptPendingPayload(cookieVal);
    if (decoded && decoded.email === normalizedEmail) {
      return decoded;
    }
  }

  try {
    const [row] = await db
      .select({
        encryptedPayload: pendingSignups.encryptedPayload,
      })
      .from(pendingSignups)
      .where(eq(pendingSignups.email, normalizedEmail))
      .limit(1);

    if (!row) return null;
    const decoded = decryptPendingPayload(row.encryptedPayload);
    if (decoded && decoded.email === normalizedEmail) {
      return decoded;
    }
    return null;
  } catch (err) {
    if (!isUndefinedTableError(err)) {
      console.warn("[TrustVault] Failed to read pending_signups row:", err);
    }
    return null;
  }
}

export async function clearPendingSignupState(email?: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete({
    name: PENDING_SIGNUP_COOKIE,
    path: "/auth",
  });

  if (email) {
    try {
      await db
        .delete(pendingSignups)
        .where(eq(pendingSignups.email, email.trim().toLowerCase()));
    } catch (err) {
      if (!isUndefinedTableError(err)) {
        console.warn("[TrustVault] Failed to clear pending_signups row:", err);
      }
    }
  }
}

/**
 * Authenticates upstream with the temporary signup credential to replace it
 * with the user's chosen password (and updated display name if changed),
 * carrying upstream Set-Cookie headers cleanly between requests.
 */
export async function completeUpstreamPasswordAndName(params: {
  email: string;
  tempPassword: string;
  newPassword: string;
  name: string;
  updateName: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const baseUrl = process.env.NEON_AUTH_BASE_URL?.replace(/\/+$/, "");
  if (!baseUrl) {
    return { ok: false, error: "Authentication service URL is not configured." };
  }

  const origin = await resolveAppOrigin();
  const baseHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    Origin: origin,
    "x-neon-auth-proxy": "nextjs",
  };

  const signInRes = await fetch(`${baseUrl}/sign-in/email`, {
    method: "POST",
    headers: baseHeaders,
    body: JSON.stringify({
      email: params.email,
      password: params.tempPassword,
    }),
  });

  if (!signInRes.ok) {
    const errBody = (await signInRes.json().catch(() => null)) as {
      message?: string;
    } | null;
    return {
      ok: false,
      error:
        errBody?.message ||
        "Your email verification session has expired. Please verify your email again.",
    };
  }

  const cookiePairs = signInRes.headers
    .getSetCookie()
    .map((raw) => raw.split(";")[0]?.trim())
    .filter(Boolean);
  const cookieHeader = cookiePairs.join("; ");

  if (!cookieHeader) {
    return {
      ok: false,
      error: "Could not establish verification session to set password.",
    };
  }

  const authedHeaders = {
    ...baseHeaders,
    Cookie: cookieHeader,
  };

  const changeRes = await fetch(`${baseUrl}/change-password`, {
    method: "POST",
    headers: authedHeaders,
    body: JSON.stringify({
      currentPassword: params.tempPassword,
      newPassword: params.newPassword,
      revokeOtherSessions: true,
    }),
  });

  if (!changeRes.ok) {
    const errBody = (await changeRes.json().catch(() => null)) as {
      message?: string;
    } | null;
    await fetch(`${baseUrl}/sign-out`, {
      method: "POST",
      headers: authedHeaders,
      body: JSON.stringify({}),
    }).catch(() => {});
    return {
      ok: false,
      error:
        errBody?.message ||
        "Could not save your chosen password. Please try again.",
    };
  }

  if (params.updateName && params.name.trim()) {
    await fetch(`${baseUrl}/update-user`, {
      method: "POST",
      headers: authedHeaders,
      body: JSON.stringify({
        name: params.name.trim(),
      }),
    }).catch(() => {});
  }

  await fetch(`${baseUrl}/sign-out`, {
    method: "POST",
    headers: authedHeaders,
    body: JSON.stringify({}),
  }).catch(() => {});

  return { ok: true };
}
