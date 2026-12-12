import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockPoolQuery,
  mockResetPassword,
  mockCheckVerificationOtp,
  mockEmailOtpResetPassword,
} = vi.hoisted(() => ({
  mockPoolQuery: vi.fn(),
  mockResetPassword: vi.fn(),
  mockCheckVerificationOtp: vi.fn(),
  mockEmailOtpResetPassword: vi.fn(),
}));

vi.mock("@/db/client", () => ({
  getPool: () => ({
    query: mockPoolQuery,
  }),
}));

vi.mock("@/lib/auth/server", () => ({
  auth: {
    resetPassword: mockResetPassword,
    emailOtp: {
      checkVerificationOtp: mockCheckVerificationOtp,
      resetPassword: mockEmailOtpResetPassword,
    },
  },
}));

import { verifyBetterAuthPasswordHash } from "@/lib/auth/password-reuse";
import { resetPasswordAction } from "@/app/auth/reset-password/actions";

function createTestScryptHash(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const dk = crypto.scryptSync(password.normalize("NFKC"), salt, 64, {
    N: 16384,
    r: 16,
    p: 1,
    maxmem: 128 * 16384 * 16 * 2,
  });
  return `${salt}:${dk.toString("hex")}`;
}

function makeResetFormData(entries: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) {
    fd.set(k, v);
  }
  return fd;
}

describe("Forgot/reset password previous-password reuse check", () => {
  const oldPassword = "OldSecurePassword!2026";
  const newPassword = "BrandNewPassword#2027";
  let oldHash: string;

  beforeEach(() => {
    vi.clearAllMocks();
    oldHash = createTestScryptHash(oldPassword);
  });

  it("verifies Better Auth salt:hex scrypt password hashes accurately", async () => {
    expect(await verifyBetterAuthPasswordHash(oldHash, oldPassword)).toBe(true);
    expect(await verifyBetterAuthPasswordHash(oldHash, newPassword)).toBe(
      false
    );
    expect(await verifyBetterAuthPasswordHash("malformed", oldPassword)).toBe(
      false
    );
  });

  it("does not leak password match when the OTP is invalid or expired", async () => {
    mockCheckVerificationOtp.mockResolvedValue({
      data: null,
      error: { message: "Invalid OTP" },
    });

    const res = await resetPasswordAction(
      { error: null, success: false },
      makeResetFormData({
        email: "user@example.com",
        otp: "000000",
        newPassword: oldPassword,
        confirmPassword: oldPassword,
      })
    );

    expect(res.success).toBe(false);
    expect(res.sameAsPrevious).toBeUndefined();
    expect(res.error).toContain("Invalid OTP");
    expect(mockPoolQuery).not.toHaveBeenCalled();
    expect(mockEmailOtpResetPassword).not.toHaveBeenCalled();
  });

  it("rejects previous password on OTP reset without consuming the OTP, then accepts a new password", async () => {
    mockCheckVerificationOtp.mockResolvedValue({
      data: { success: true },
      error: null,
    });
    mockPoolQuery.mockResolvedValue({ rows: [{ password: oldHash }] });
    mockEmailOtpResetPassword.mockResolvedValue({
      data: { success: true },
      error: null,
    });

    const sameRes = await resetPasswordAction(
      { error: null, success: false },
      makeResetFormData({
        email: "user@example.com",
        otp: "123456",
        newPassword: oldPassword,
        confirmPassword: oldPassword,
      })
    );

    expect(sameRes.success).toBe(false);
    expect(sameRes.sameAsPrevious).toBe(true);
    expect(sameRes.error).toMatch(/same as your previous password/i);
    expect(mockEmailOtpResetPassword).not.toHaveBeenCalled();

    const newRes = await resetPasswordAction(
      { error: null, success: false },
      makeResetFormData({
        email: "user@example.com",
        otp: "123456",
        newPassword,
        confirmPassword: newPassword,
      })
    );

    expect(newRes).toEqual({ error: null, success: true });
    expect(mockEmailOtpResetPassword).toHaveBeenCalledWith({
      email: "user@example.com",
      otp: "123456",
      password: newPassword,
    });
  });

  it("rejects previous password on token-link reset without consuming the token, then accepts a new password", async () => {
    mockPoolQuery.mockResolvedValue({ rows: [{ password: oldHash }] });
    mockResetPassword.mockResolvedValue({
      data: { status: true },
      error: null,
    });

    const sameRes = await resetPasswordAction(
      { error: null, success: false },
      makeResetFormData({
        token: "valid-reset-token-123",
        newPassword: oldPassword,
        confirmPassword: oldPassword,
      })
    );

    expect(sameRes.success).toBe(false);
    expect(sameRes.sameAsPrevious).toBe(true);
    expect(sameRes.error).toMatch(/same as your previous password/i);
    expect(mockResetPassword).not.toHaveBeenCalled();

    const newRes = await resetPasswordAction(
      { error: null, success: false },
      makeResetFormData({
        token: "valid-reset-token-123",
        newPassword,
        confirmPassword: newPassword,
      })
    );

    expect(newRes).toEqual({ error: null, success: true });
    expect(mockResetPassword).toHaveBeenCalledWith({
      token: "valid-reset-token-123",
      newPassword,
    });
  });
});
