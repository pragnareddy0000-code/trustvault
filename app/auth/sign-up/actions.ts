"use server";

import { sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { profiles } from "@/db/schema";
import { syncProfileAndAuditLogin } from "@/lib/auth/current-user";
import { resolveAppOrigin } from "@/lib/auth/origin";
import {
  clearPendingSignupState,
  completeUpstreamPasswordAndName,
  generateTempPassword,
  loadPendingSignupState,
  savePendingSignupState,
} from "@/lib/auth/pending-signup";
import { sendVerificationChallenge } from "@/lib/auth/send-verification";
import { auth } from "@/lib/auth/server";
import { verifyGenuineEmail } from "@/lib/auth/verify-email-address";
import type { AuthActionState } from "../sign-in/actions";

export interface SignupVerificationState {
  ok: boolean;
  email: string | null;
  alreadyVerified?: boolean;
  method?: "otp" | "link";
  message: string | null;
  error: string | null;
}

export interface SignupOtpVerifyState {
  verified: boolean;
  email: string | null;
  error: string | null;
}

export async function requestSignupVerificationAction(
  _prevState: SignupVerificationState,
  formData: FormData
): Promise<SignupVerificationState> {
  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();

  if (!name) {
    return {
      ok: false,
      email: email || null,
      message: null,
      error: "Please enter your full name first.",
    };
  }

  const emailCheck = await verifyGenuineEmail(email);
  if (!emailCheck.genuine) {
    return {
      ok: false,
      email: email || null,
      message: null,
      error: emailCheck.reason,
    };
  }

  const existingProfile = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(sql`lower(${profiles.email}) = ${email}`)
    .limit(1);

  if (existingProfile.length > 0) {
    return {
      ok: false,
      email,
      message: null,
      error: "An account with this email already exists. Please sign in instead.",
    };
  }

  const existingPending = await loadPendingSignupState(email);
  if (existingPending?.verified) {
    return {
      ok: true,
      alreadyVerified: true,
      email,
      message:
        "This email is already verified. Enter your password below to create your account.",
      error: null,
    };
  }

  let tempPassword = existingPending?.tempPassword;
  const isInitialRequest = !tempPassword;

  if (isInitialRequest) {
    tempPassword = generateTempPassword();
    const origin = await resolveAppOrigin();
    const callbackURL = `${origin}/auth/verify-email`;

    // Neon Auth automatically sends the initial verification email on signUp.email().
    // Do not call sendVerificationChallenge() right after it, or two emails are sent.
    const signUpRes = await auth.signUp.email({
      name,
      email,
      password: tempPassword,
      callbackURL,
    });

    await auth.signOut().catch(() => {});

    if (signUpRes.error) {
      const msg = signUpRes.error.message || "Could not start email verification.";
      const lower = msg.toLowerCase();
      if (lower.includes("already") || lower.includes("exist")) {
        return {
          ok: false,
          email,
          message: null,
          error:
            "An account with this email already exists. Please sign in instead.",
        };
      }
      return {
        ok: false,
        email,
        message: null,
        error: msg,
      };
    }
  }

  await savePendingSignupState({
    email,
    name,
    tempPassword: tempPassword!,
    verified: false,
  });

  if (isInitialRequest) {
    return {
      ok: true,
      email,
      method: "otp",
      message: `A 6-digit verification code has been sent to ${email}.`,
      error: null,
    };
  }

  // Only resend explicitly when the user clicks Resend code on an existing pending signup.
  const sent = await sendVerificationChallenge(email);
  if (!sent.ok) {
    return {
      ok: false,
      email,
      message: null,
      error:
        sent.errorMessage ||
        "Could not send verification code to your email. Please try again.",
    };
  }

  return {
    ok: true,
    email,
    method: sent.method ?? "otp",
    message:
      sent.method === "link"
        ? `A verification link has been resent to ${email}.`
        : `A 6-digit verification code has been resent to ${email}.`,
    error: null,
  };
}

export async function verifySignupOtpAction(
  _prevState: SignupOtpVerifyState,
  formData: FormData
): Promise<SignupOtpVerifyState> {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const otp = String(formData.get("otp") || "").replace(/\s+/g, "").trim();

  if (!email || !email.includes("@")) {
    return {
      verified: false,
      email: null,
      error: "Enter a valid email address first.",
    };
  }

  if (!otp) {
    return {
      verified: false,
      email,
      error: "Enter the 6-digit verification code sent to your email.",
    };
  }

  const pending = await loadPendingSignupState(email);
  if (!pending) {
    return {
      verified: false,
      email,
      error: "Click Verify email first to receive a verification code.",
    };
  }

  const verifyRes = await auth.emailOtp.verifyEmail({
    email,
    otp,
  });

  if (verifyRes.error) {
    return {
      verified: false,
      email,
      error:
        verifyRes.error.message ||
        "Invalid or expired verification code. Please check it or request a new code.",
    };
  }

  // Keep the user signed out until they set a password and submit Create account.
  await auth.signOut().catch(() => {});

  await savePendingSignupState({
    email: pending.email,
    name: pending.name,
    tempPassword: pending.tempPassword,
    verified: true,
  });

  return {
    verified: true,
    email,
    error: null,
  };
}

export async function signUpWithEmail(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");

  if (!name || !email) {
    return {
      error: "Full name and a verified email address are required.",
    };
  }

  const verifiedPending = await loadPendingSignupState(email);
  if (!verifiedPending || !verifiedPending.verified || verifiedPending.email !== email) {
    return {
      error:
        "Please verify your email address first before entering a password and creating your account.",
    };
  }

  if (password.length < 8) {
    return {
      error: "Password must be at least 8 characters.",
    };
  }

  const pwUpdate = await completeUpstreamPasswordAndName({
    email,
    tempPassword: verifiedPending.tempPassword,
    newPassword: password,
    name,
    updateName: name !== verifiedPending.name,
  });

  if (!pwUpdate.ok) {
    return { error: pwUpdate.error };
  }

  const signInRes = await auth.signIn.email({
    email,
    password,
  });

  if (signInRes.error) {
    return {
      error:
        signInRes.error.message ||
        "Password was set, but automatic sign-in failed. Please sign in manually.",
    };
  }

  const signInPayload = (
    signInRes.data as {
      user?: {
        id?: string;
        email?: string;
        name?: string | null;
        emailVerified?: boolean;
      };
      session?: { id?: string; token?: string };
      token?: string;
    } | null
  );

  if (signInPayload?.user?.id && signInPayload.user.email) {
    await syncProfileAndAuditLogin({
      id: signInPayload.user.id,
      email: signInPayload.user.email,
      name: signInPayload.user.name ?? name,
      sessionId:
        signInPayload.session?.id ??
        signInPayload.session?.token ??
        signInPayload.token ??
        null,
      source: "server_action_signup",
    });
  }

  await clearPendingSignupState(email);
  redirect("/dashboard");
}
