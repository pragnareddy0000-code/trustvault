import { resolveAppOrigin } from "@/lib/auth/origin";
import { auth } from "@/lib/auth/server";

export type VerificationMethod = "otp" | "link";

/**
 * Triggers Neon Auth email verification, preferring 6-digit Email OTP
 * (matching VerifyEmailForm) and falling back to verification link delivery.
 */
export async function sendVerificationChallenge(email: string): Promise<{
  ok: boolean;
  method?: VerificationMethod;
  errorMessage?: string;
}> {
  const otpResult = await auth.emailOtp
    .sendVerificationOtp({
      email,
      type: "email-verification",
    })
    .catch((err: unknown) => ({
      data: null,
      error: {
        message:
          err instanceof Error ? err.message : "Failed to send verification OTP.",
      },
    }));

  if (otpResult && !otpResult.error) {
    return { ok: true, method: "otp" };
  }

  console.warn("[TrustVault] sendVerificationOtp failed, falling back to sendVerificationEmail:", {
    status: (otpResult?.error as { status?: number } | null)?.status,
    message: otpResult?.error?.message,
  });

  const origin = await resolveAppOrigin();
  const callbackURL = `${origin}/auth/verify-email`;

  const linkResult = await auth
    .sendVerificationEmail({
      email,
      callbackURL,
    })
    .catch((err: unknown) => ({
      data: null,
      error: {
        message:
          err instanceof Error
            ? err.message
            : "Failed to send verification email.",
      },
    }));

  if (linkResult && !linkResult.error) {
    return { ok: true, method: "link" };
  }

  console.warn("[TrustVault] sendVerificationEmail fallback failed:", {
    status: (linkResult?.error as { status?: number } | null)?.status,
    message: linkResult?.error?.message,
  });

  return {
    ok: false,
    errorMessage:
      otpResult?.error?.message ||
      linkResult?.error?.message ||
      "Could not send verification OTP to your email. Please try again.",
  };
}
