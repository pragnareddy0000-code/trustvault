"use server";

import { redirect } from "next/navigation";
import { recordAuditEvent } from "@/lib/audit/record";
import { syncProfileAndAuditLogin } from "@/lib/auth/current-user";
import { sendVerificationChallenge } from "@/lib/auth/send-verification";
import { auth } from "@/lib/auth/server";

export interface AuthActionState {
  error: string | null;
}

export async function signInWithEmail(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");

  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  const result = await auth.signIn.email({
    email,
    password,
  });

  if (result.error) {
    await recordAuditEvent({
      actorId: null,
      actorEmail: email,
      action: "login_failed",
      metadata: { source: "server_action" },
    }).catch(() => {});

    const errMsg = result.error.message || "Invalid email or password.";
    const needsVerification =
      errMsg.toLowerCase().includes("verif") ||
      (result.error as { status?: number }).status === 403;

    if (needsVerification) {
      const sent = await sendVerificationChallenge(email);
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

    return { error: errMsg };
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

  if (sessionData?.user && sessionData.user.emailVerified === false) {
    await auth.signOut().catch(() => {});
    const sent = await sendVerificationChallenge(email);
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

  if (sessionData?.user?.id && sessionData.user.email) {
    await syncProfileAndAuditLogin({
      id: sessionData.user.id,
      email: sessionData.user.email,
      name: sessionData.user.name ?? null,
      sessionId:
        sessionData.session?.id ?? sessionData.session?.token ?? null,
      source: "server_action_signin",
    });
  }

  redirect("/dashboard");
}
