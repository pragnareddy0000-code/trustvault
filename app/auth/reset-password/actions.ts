"use server";

import { auth } from "@/lib/auth/server";

export interface ResetPasswordState {
  error: string | null;
  success: boolean;
}

export async function resetPasswordAction(
  _prevState: ResetPasswordState,
  formData: FormData
): Promise<ResetPasswordState> {
  const token = String(formData.get("token") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const otp = String(formData.get("otp") || "").trim();
  const newPassword = String(formData.get("newPassword") || "");
  const confirmPassword = String(formData.get("confirmPassword") || "");

  if (newPassword.length < 8) {
    return {
      error: "Password must be at least 8 characters.",
      success: false,
    };
  }

  if (newPassword !== confirmPassword) {
    return {
      error: "Passwords do not match.",
      success: false,
    };
  }

  if (token) {
    const result = await auth.resetPassword({
      newPassword,
      token,
    });

    if (result.error) {
      return {
        error:
          result.error.message ||
          "This password reset link is invalid or has expired.",
        success: false,
      };
    }

    return { error: null, success: true };
  }

  if (!email || !email.includes("@") || !otp) {
    return {
      error:
        "Please enter your email address and the verification code from your email.",
      success: false,
    };
  }

  const otpResult = await auth.emailOtp.resetPassword({
    email,
    otp,
    password: newPassword,
  });

  if (otpResult.error) {
    return {
      error:
        otpResult.error.message ||
        "Invalid or expired reset code. Please request a new one.",
      success: false,
    };
  }

  return { error: null, success: true };
}
