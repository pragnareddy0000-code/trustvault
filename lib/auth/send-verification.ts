import { resolveAppOrigin } from "@/lib/auth/origin";
import { auth } from "@/lib/auth/server";

/**
 * Triggers Neon Auth email verification (link or 6-digit OTP depending on project config).
 */
export async function sendVerificationChallenge(email: string): Promise<{
  ok: boolean;
  errorMessage?: string;
}> {
  const origin = await resolveAppOrigin();
  const callbackURL = `${origin}/auth/verify-email`;

  const result = await auth.sendVerificationEmail({
    email,
    callbackURL,
  });

  if (!result.error) {
    return { ok: true };
  }

  const otpFallback = await auth.emailOtp
    .sendVerificationOtp({
      email,
      type: "email-verification",
    })
    .catch(() => null);

  if (otpFallback && !otpFallback.error) {
    return { ok: true };
  }

  return {
    ok: false,
    errorMessage:
      result.error.message ||
      "Could not send verification OTP to your email. Please try again.",
  };
}
