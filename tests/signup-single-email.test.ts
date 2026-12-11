import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  cookieStoreMap,
  mockSignUpEmail,
  mockSignOut,
  mockSendVerificationChallenge,
} = vi.hoisted(() => ({
  cookieStoreMap: new Map<string, string>(),
  mockSignUpEmail: vi.fn(async () => ({ data: { user: { id: "u1" } }, error: null })),
  mockSignOut: vi.fn(async () => ({ data: null, error: null })),
  mockSendVerificationChallenge: vi.fn(async () => ({
    ok: true,
    method: "otp" as const,
  })),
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

vi.mock("@/lib/auth/verify-email-address", () => ({
  verifyGenuineEmail: vi.fn(async (email: string) => ({
    email: email.trim().toLowerCase(),
    genuine: true,
    dnsVerified: true,
    disposable: false,
    mxHost: "mx.test.local",
    reason: "Valid",
  })),
}));

vi.mock("@/lib/auth/server", () => ({
  auth: {
    signUp: { email: mockSignUpEmail },
    signOut: mockSignOut,
  },
}));

vi.mock("@/lib/auth/send-verification", () => ({
  sendVerificationChallenge: mockSendVerificationChallenge,
}));

vi.mock("@/db/client", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    }),
    insert: () => ({
      values: () => ({
        onConflictDoUpdate: async () => [],
      }),
    }),
  },
}));

import { requestSignupVerificationAction } from "@/app/auth/sign-up/actions";

describe("Single verification email on Verify email vs Resend", () => {
  beforeEach(() => {
    cookieStoreMap.clear();
    mockSignUpEmail.mockClear();
    mockSignOut.mockClear();
    mockSendVerificationChallenge.mockClear();
    process.env.NEON_AUTH_COOKIE_SECRET =
      "test-cookie-secret-at-least-32-chars-long-001";
  });

  it("sends only 1 email on initial Verify email (via signUp) and 1 email on explicit Resend", async () => {
    const fd = new FormData();
    fd.set("name", "Alice");
    fd.set("email", "alice@sseptp.org");

    const initialState = { ok: false, email: null, message: null, error: null };

    // 1. Initial Verify email click
    const first = await requestSignupVerificationAction(initialState, fd);
    expect(first.ok).toBe(true);
    expect(mockSignUpEmail).toHaveBeenCalledTimes(1);
    expect(mockSendVerificationChallenge).toHaveBeenCalledTimes(0);

    // 2. Explicit Resend code click
    const resend = await requestSignupVerificationAction(initialState, fd);
    expect(resend.ok).toBe(true);
    expect(mockSignUpEmail).toHaveBeenCalledTimes(1);
    expect(mockSendVerificationChallenge).toHaveBeenCalledTimes(1);
  });
});
