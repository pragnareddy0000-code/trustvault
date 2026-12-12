"use server";

import { redirect } from "next/navigation";
import { recordAuditEvent } from "@/lib/audit/record";
import {
  resolveSessionIdByToken,
  syncProfileAndAuditLogin,
} from "@/lib/auth/current-user";
import { sendVerificationChallenge } from "@/lib/auth/send-verification";
import { auth } from "@/lib/auth/server";

export interface AuthActionState {
  error: string | null;
}

interface SignInUserShape {
  id?: string;
  email?: string;
  name?: string | null;
  emailVerified?: boolean;
}

interface SignInResponseShape {
  user?: SignInUserShape;
  token?: string;
  session?: { id?: string; token?: string };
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

  const signInData = (result.data ?? null) as SignInResponseShape | null;
  let user = signInData?.user;
  let sessionId =
    signInData?.session?.id ??
    (signInData?.token
      ? await resolveSessionIdByToken(signInData.token)
      : null);

  if (!user?.id || !user.email || (!sessionId && user.emailVerified !== false)) {
    const sessionRes = await auth.getSession();
    const sessionData = (
      sessionRes as { data?: SignInResponseShape | null }
    )?.data;
    if (sessionData?.user) {
      user = sessionData.user;
    }
    sessionId =
      sessionId ??
      sessionData?.session?.id ??
      sessionData?.session?.token ??
      null;
  }

  if (user && user.emailVerified === false) {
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

  if (user?.id && user.email) {
    await syncProfileAndAuditLogin({
      id: user.id,
      email: user.email,
      name: user.name ?? null,
      sessionId,
      source: "server_action_signin",
    });
  }

  redirect("/dashboard");
}
