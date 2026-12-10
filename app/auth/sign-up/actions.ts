"use server";

import { redirect } from "next/navigation";
import { syncProfileAndAuditLogin } from "@/lib/auth/current-user";
import { resolveAppOrigin } from "@/lib/auth/origin";
import { sendVerificationChallenge } from "@/lib/auth/send-verification";
import { auth } from "@/lib/auth/server";
import { verifyGenuineEmail } from "@/lib/auth/verify-email-address";
import type { AuthActionState } from "../sign-in/actions";

export async function signUpWithEmail(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");

  if (!name || !email || password.length < 8) {
    return {
      error:
        "Name, valid email, and a password of at least 8 characters are required.",
    };
  }

  const emailCheck = await verifyGenuineEmail(email);
  if (!emailCheck.genuine) {
    return { error: emailCheck.reason };
  }

  const origin = await resolveAppOrigin();
  const callbackURL = `${origin}/auth/verify-email`;

  const result = await auth.signUp.email({
    name,
    email,
    password,
    callbackURL,
  });

  if (result.error) {
    return { error: result.error.message || "Could not create account." };
  }

  const sessionRes = await auth.getSession();
  const sessionData = (
    sessionRes as {
      data?: {
        user?: {
          id?: string;
          email?: string;
          name?: string | null;
          emailVerified?: boolean;
        };
        session?: { id?: string; token?: string };
      } | null;
    }
  )?.data;

  // Enforce backend mailbox verification: do not admit unverified/fake emails
  // into TrustVault or profiles until they prove ownership via OTP/link.
  if (sessionData?.user?.emailVerified === true && sessionData.user.id && sessionData.user.email) {
    await syncProfileAndAuditLogin({
      id: sessionData.user.id,
      email: sessionData.user.email,
      name: sessionData.user.name ?? name,
      sessionId:
        sessionData.session?.id ?? sessionData.session?.token ?? null,
      source: "server_action_signup",
    });
    redirect("/dashboard");
  }

  const sent = await sendVerificationChallenge(email);
  await auth.signOut().catch(() => {});

  if (sent.ok) {
    redirect(
      `/auth/verify-email?email=${encodeURIComponent(email)}&sent=1&method=${sent.method ?? "otp"}`
    );
  }

  redirect(
    `/auth/verify-email?email=${encodeURIComponent(email)}&sendError=${encodeURIComponent(
      sent.errorMessage || "Could not send verification code to your email."
    )}`
  );
}
