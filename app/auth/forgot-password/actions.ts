"use server";

import { resolveAppOrigin } from "@/lib/auth/origin";
import { auth } from "@/lib/auth/server";

export interface ForgotPasswordState {
  error: string | null;
  success: string | null;
  sentEmail?: string;
}

export async function requestPasswordResetAction(
  _prevState: ForgotPasswordState,
  formData: FormData
): Promise<ForgotPasswordState> {
  const email = String(formData.get("email") || "").trim().toLowerCase();

  if (!email || !email.includes("@")) {
    return { error: "Please enter a valid email address.", success: null };
  }

  const origin = await resolveAppOrigin();
  const redirectTo = `${origin}/auth/reset-password`;

  const result = await auth.requestPasswordReset({
    email,
    redirectTo,
  });

  if (result.error) {
    return {
      error:
        result.error.message ||
        "Could not send password reset email. Please try again.",
      success: null,
    };
  }

  return {
    error: null,
    sentEmail: email,
    success:
      "If an account exists for that email, a password reset link or code has been sent. Please check your inbox.",
  };
}
