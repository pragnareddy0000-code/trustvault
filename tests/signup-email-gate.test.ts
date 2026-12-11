import { beforeEach, describe, expect, it, vi } from "vitest";

const { cookieStoreMap } = vi.hoisted(() => ({
  cookieStoreMap: new Map<string, string>(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => {
      const value = cookieStoreMap.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
    set: (name: string, value: string) => {
      cookieStoreMap.set(name, value);
    },
    delete: (arg: string | { name: string }) => {
      const key = typeof arg === "string" ? arg : arg.name;
      cookieStoreMap.delete(key);
    },
  })),
  headers: vi.fn(async () => new Headers()),
}));

import {
  decryptPendingPayload,
  encryptPendingPayload,
  PENDING_SIGNUP_COOKIE,
} from "@/lib/auth/pending-signup";
import { signUpWithEmail } from "@/app/auth/sign-up/actions";

describe("Gated sign-up email verification before password entry", () => {
  beforeEach(() => {
    cookieStoreMap.clear();
    process.env.NEON_AUTH_COOKIE_SECRET =
      "test-cookie-secret-at-least-32-chars-long-001";
  });

  it("encrypts, decrypts, and rejects tampered or expired pending signup payloads", () => {
    const sealed = encryptPendingPayload({
      email: "alice@example.com",
      name: "Alice",
      tempPassword: "TempPassword123!Aa",
      verified: true,
      exp: Date.now() + 60_000,
    });

    const decoded = decryptPendingPayload(sealed);
    expect(decoded).not.toBeNull();
    expect(decoded?.email).toBe("alice@example.com");
    expect(decoded?.verified).toBe(true);

    // Tampered ciphertext/tag must fail
    const parts = sealed.split(".");
    const tampered = `${parts[0]}.${parts[1]}.AAAA${parts[2].slice(4)}`;
    expect(decryptPendingPayload(tampered)).toBeNull();

    // Expired payload must fail
    const expired = encryptPendingPayload({
      email: "alice@example.com",
      name: "Alice",
      tempPassword: "TempPassword123!Aa",
      verified: true,
      exp: Date.now() - 1000,
    });
    expect(decryptPendingPayload(expired)).toBeNull();
  });

  it("blocks signUpWithEmail when email has not completed OTP verification", async () => {
    const fd = new FormData();
    fd.set("name", "Alice");
    fd.set("email", "alice@sseptp.org");
    fd.set("password", "StrongPass123!");

    // Case 1: no verification cookie at all
    const noCookieRes = await signUpWithEmail({ error: null }, fd);
    expect(noCookieRes.error).toContain("verify your email address first");

    // Case 2: OTP was sent (verified: false) but not yet verified
    cookieStoreMap.set(
      PENDING_SIGNUP_COOKIE,
      encryptPendingPayload({
        email: "alice@sseptp.org",
        name: "Alice",
        tempPassword: "TempPassword123!Aa",
        verified: false,
        exp: Date.now() + 60_000,
      })
    );
    const unverifiedRes = await signUpWithEmail({ error: null }, fd);
    expect(unverifiedRes.error).toContain("verify your email address first");

    // Case 3: verified for a different email than submitted
    cookieStoreMap.set(
      PENDING_SIGNUP_COOKIE,
      encryptPendingPayload({
        email: "other@sseptp.org",
        name: "Alice",
        tempPassword: "TempPassword123!Aa",
        verified: true,
        exp: Date.now() + 60_000,
      })
    );
    const mismatchRes = await signUpWithEmail({ error: null }, fd);
    expect(mismatchRes.error).toContain("verify your email address first");
  });
});
