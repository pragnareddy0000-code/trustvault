import crypto from "node:crypto";
import { getPool } from "@/db/client";
import { auth } from "@/lib/auth/server";

const SCRYPT_PARAMS = {
  N: 16384,
  r: 16,
  p: 1,
  keyLen: 64,
  maxmem: 128 * 16384 * 16 * 2,
};

/**
 * Verifies a plaintext password against a Better Auth credential hash (`salt:hexKey`)
 * using Node's native `crypto.scrypt` and `crypto.timingSafeEqual`.
 */
export async function verifyBetterAuthPasswordHash(
  storedHash: string,
  candidatePassword: string
): Promise<boolean> {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(
      candidatePassword.normalize("NFKC"),
      salt,
      SCRYPT_PARAMS.keyLen,
      {
        N: SCRYPT_PARAMS.N,
        r: SCRYPT_PARAMS.r,
        p: SCRYPT_PARAMS.p,
        maxmem: SCRYPT_PARAMS.maxmem,
      },
      (err, key) => {
        if (err) reject(err);
        else resolve(key);
      }
    );
  });

  const derivedBuf = Buffer.from(derived.toString("hex").toLowerCase(), "utf8");
  const expectedBuf = Buffer.from(expectedHex.toLowerCase(), "utf8");
  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

async function fetchStoredCredentialHashByEmail(
  email: string
): Promise<{ ok: true; hash: string | null } | { ok: false }> {
  try {
    const res = await getPool().query<{ password: string | null }>(
      `SELECT a.password
         FROM neon_auth."user" u
         JOIN neon_auth.account a ON a."userId" = u.id
        WHERE lower(u.email) = $1
          AND a."providerId" = 'credential'
          AND a.password IS NOT NULL
        LIMIT 1`,
      [email]
    );
    return { ok: true, hash: res.rows[0]?.password ?? null };
  } catch {
    return { ok: false };
  }
}

async function fetchStoredCredentialHashByResetToken(
  token: string
): Promise<{ ok: true; hash: string | null } | { ok: false }> {
  try {
    const res = await getPool().query<{ password: string | null }>(
      `SELECT a.password
         FROM neon_auth.verification v
         JOIN neon_auth."user" u ON u.id::text = v.value
         LEFT JOIN neon_auth.account a
           ON a."userId" = u.id AND a."providerId" = 'credential'
        WHERE v.identifier = $1
          AND v."expiresAt" > now()
        LIMIT 1`,
      [`reset-password:${token}`]
    );
    return { ok: true, hash: res.rows[0]?.password ?? null };
  } catch {
    return { ok: false };
  }
}

async function checkSamePasswordStatelesslyViaNeonAuth(
  email: string,
  candidatePassword: string
): Promise<boolean> {
  const baseUrl = process.env.NEON_AUTH_BASE_URL?.replace(/\/$/, "");
  if (!baseUrl) return false;

  try {
    const res = await fetch(`${baseUrl}/sign-in/email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: process.env.APP_URL || "http://localhost:3000",
      },
      body: JSON.stringify({
        email,
        password: candidatePassword,
        rememberMe: false,
      }),
    });

    if (res.ok) {
      const setCookies =
        typeof res.headers.getSetCookie === "function"
          ? res.headers.getSetCookie()
          : [];
      const cookieHeader = setCookies
        .map((c) => c.split(";")[0])
        .filter(Boolean)
        .join("; ");
      const body = (await res.json().catch(() => null)) as {
        token?: string;
      } | null;

      if (cookieHeader || body?.token) {
        await fetch(`${baseUrl}/sign-out`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: process.env.APP_URL || "http://localhost:3000",
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
            ...(body?.token ? { Authorization: `Bearer ${body.token}` } : {}),
          },
          body: "{}",
        }).catch(() => {});
      }
      return true;
    }

    if (res.status === 403) {
      const errBody = (await res.json().catch(() => null)) as {
        code?: string;
      } | null;
      if (errBody?.code === "EMAIL_NOT_VERIFIED") {
        return true;
      }
    }
  } catch {
    // Ignore network probe failures and let resetPassword handle normally
  }

  return false;
}

export type PasswordResetReuseCheck =
  | { status: "ok" }
  | { status: "same_as_previous" }
  | { status: "invalid_otp"; message?: string };

/**
 * Checks whether a proposed reset password matches the user's existing password.
 * Proof of reset authority (valid token or OTP) is ALWAYS verified first so
 * unauthenticated callers cannot probe passwords.
 */
export async function checkResetPasswordAgainstPrevious(input: {
  token?: string;
  email?: string;
  otp?: string;
  newPassword: string;
}): Promise<PasswordResetReuseCheck> {
  if (input.token) {
    const dbCheck = await fetchStoredCredentialHashByResetToken(input.token);
    if (dbCheck.ok && dbCheck.hash) {
      const isSame = await verifyBetterAuthPasswordHash(
        dbCheck.hash,
        input.newPassword
      );
      if (isSame) {
        return { status: "same_as_previous" };
      }
    }
    return { status: "ok" };
  }

  if (input.email && input.otp) {
    const otpCheck = await auth.emailOtp.checkVerificationOtp({
      email: input.email,
      type: "forget-password",
      otp: input.otp,
    });

    if (otpCheck.error) {
      return {
        status: "invalid_otp",
        message:
          otpCheck.error.message ||
          "Invalid or expired reset code. Please request a new one.",
      };
    }

    const dbCheck = await fetchStoredCredentialHashByEmail(input.email);
    if (dbCheck.ok) {
      if (dbCheck.hash) {
        const isSame = await verifyBetterAuthPasswordHash(
          dbCheck.hash,
          input.newPassword
        );
        if (isSame) {
          return { status: "same_as_previous" };
        }
      }
      return { status: "ok" };
    }

    const isSameStateless = await checkSamePasswordStatelesslyViaNeonAuth(
      input.email,
      input.newPassword
    );
    if (isSameStateless) {
      return { status: "same_as_previous" };
    }
  }

  return { status: "ok" };
}
