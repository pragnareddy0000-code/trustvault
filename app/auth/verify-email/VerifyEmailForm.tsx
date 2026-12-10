"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { VerifyEmailField } from "@/components/VerifyEmailField";
import {
  sendVerificationEmailAction,
  verifyEmailCodeAction,
  type SendVerificationState,
  type VerifyOtpState,
} from "./actions";

const initialOtpState: VerifyOtpState = {
  error: null,
  verified: false,
};

export function VerifyEmailForm({
  defaultEmail,
  initialSent,
  initialMethod = "otp",
  initialSendError = null,
  tokenVerification,
}: {
  defaultEmail: string;
  initialSent: boolean;
  initialMethod?: "otp" | "link";
  initialSendError?: string | null;
  tokenVerification: {
    attempted: boolean;
    verified: boolean;
    error: string | null;
  };
}) {
  const [email, setEmail] = useState(defaultEmail);
  const [sendState, sendAction, isSending] = useActionState(
    sendVerificationEmailAction,
    {
      error: initialSendError,
      success: initialSent
        ? initialMethod === "link"
          ? "A verification link has been sent to your email."
          : "A 6-digit verification code (OTP) has been sent to your email."
        : null,
      sentEmail: initialSent ? defaultEmail : undefined,
    } satisfies SendVerificationState
  );
  const [otpState, otpAction, isVerifyingOtp] = useActionState(
    verifyEmailCodeAction,
    initialOtpState
  );

  const isVerified =
    (tokenVerification.attempted && tokenVerification.verified) ||
    otpState.verified;

  if (isVerified) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
        <div className="dash-panel p-8">
          <h1 className="text-2xl font-bold text-[var(--accent-teal)]">
            Email verified
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Your email address has been verified on the backend. You can now
            sign in to TrustVault.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <Link href="/auth/sign-in" className="dash-pill-teal w-full py-2.5">
              Sign in to TrustVault
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <div className="dash-panel p-8">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">
          Verify email address
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Mailbox ownership is verified by the backend via OTP before accessing
          TrustVault.
        </p>

        {tokenVerification.attempted && tokenVerification.error && (
          <p className="mt-4 rounded-[10px] border border-[var(--accent-red)]/40 bg-[var(--accent-red)]/10 px-3 py-2 text-xs text-[var(--accent-red)]">
            Verification link failed: {tokenVerification.error}
          </p>
        )}

        <form action={sendAction} className="mt-6 space-y-4">
          <VerifyEmailField
            value={email}
            onEmailChange={setEmail}
            showInboxLink={false}
          />

          {sendState.error && (
            <p className="rounded-[10px] border border-[var(--accent-red)]/40 bg-[var(--accent-red)]/10 px-3 py-2 text-xs text-[var(--accent-red)]">
              {sendState.error}
            </p>
          )}

          {sendState.success && (
            <p className="rounded-[10px] border border-[var(--accent-teal)]/40 bg-[var(--accent-teal-dim)] px-3 py-2 text-xs text-[var(--accent-teal)]">
              {sendState.success}
            </p>
          )}

          <button
            type="submit"
            disabled={isSending}
            className="dash-pill-teal w-full py-2.5"
          >
            {isSending
              ? "Sending..."
              : sendState.success
                ? "Resend verification code"
                : "Send verification code"}
          </button>
        </form>

        {(sendState.success || Boolean(defaultEmail)) && (
          <>
            <div className="my-6 border-t border-[var(--border-subtle)]" />

            <form action={otpAction} className="space-y-4">
              <input
                type="hidden"
                name="email"
                value={sendState.sentEmail || email}
              />

              <div>
                <label
                  htmlFor="otp"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Paste your verification code
                </label>
                <input
                  id="otp"
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  placeholder="Paste the 6-digit code from your email"
                  className="dash-input mt-1 font-mono tracking-widest"
                />
              </div>

              {otpState.error && (
                <p className="rounded-[10px] border border-[var(--accent-red)]/40 bg-[var(--accent-red)]/10 px-3 py-2 text-xs text-[var(--accent-red)]">
                  {otpState.error}
                </p>
              )}

              <button
                type="submit"
                disabled={isVerifyingOtp}
                className="dash-pill w-full py-2.5 text-[var(--accent-teal)]"
              >
                {isVerifyingOtp ? "Verifying code..." : "Verify code"}
              </button>
            </form>
          </>
        )}

        <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
          <Link
            href="/auth/sign-in"
            className="text-[var(--accent-teal)] hover:underline"
          >
            Back to Sign in
          </Link>{" "}
          ·{" "}
          <Link
            href="/auth/sign-up"
            className="text-[var(--accent-teal)] hover:underline"
          >
            Create account
          </Link>
        </p>
      </div>
    </main>
  );
}
