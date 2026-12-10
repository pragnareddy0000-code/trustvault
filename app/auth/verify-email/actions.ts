"use server";

import { sendVerificationChallenge } from "@/lib/auth/send-verification";
import { auth } from "@/lib/auth/server";
import { verifyGenuineEmail } from "@/lib/auth/verify-email-address";

export interface SendVerificationState {
  error: string | null;
  success: string | null;
  sentEmail?: string;
}

export interface VerifyOtpState {
  error: string | null;
  verified: boolean;
}

export async function sendVerificationEmailAction(
  _prevState: SendVerificationState,
  formData: FormData
): Promise<SendVerificationState> {
  const email = String(formData.get("email") || "").trim().toLowerCase();

  const check = await verifyGenuineEmail(email);
  if (!check.genuine) {
    return {
      error: "This is a fake email ID.",
      success: null,
    };
  }

  const sent = await sendVerificationChallenge(email);
  if (!sent.ok) {
    return {
      error:
        sent.errorMessage ||
        "Could not send OTP to your email. Please try again.",
      success: null,
    };
  }

  return {
    error: null,
    sentEmail: email,
    success:
      sent.method === "link"
        ? "A verification link has been sent to your email."
        : "A 6-digit verification code (OTP) has been sent to your email.",
  };
}

export async function verifyEmailCodeAction(
  _prevState: VerifyOtpState,
  formData: FormData
): Promise<VerifyOtpState> {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const otp = String(formData.get("otp") || "").replace(/\s+/g, "").trim();

  if (!email || !email.includes("@")) {
    return {
      error: "Please enter the email address you are verifying.",
      verified: false,
    };
  }

  if (!otp) {
    return {
      error: "Please enter or paste the verification code from your email.",
      verified: false,
    };
  }

  const result = await auth.emailOtp.verifyEmail({
    email,
    otp,
  });

  if (result.error) {
    return {
      error:
        result.error.message ||
        "Invalid or expired verification code. Please check the code or request a new one.",
      verified: false,
    };
  }

  return { error: null, verified: true };
}
