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
  tokenVerification,
}: {
  defaultEmail: string;
  initialSent: boolean;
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
      error: null,
      success: initialSent ? "OTP has been sent to your email." : null,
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
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-xl">
          <h1 className="text-2xl font-bold text-white">Email verified</h1>
          <p className="mt-2 text-sm text-emerald-300">
            Your email address has been verified on the backend. You can now
            sign in to TrustVault.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <Link
              href="/auth/sign-in"
              className="w-full rounded-lg bg-sky-500 py-2.5 text-center text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
            >
              Sign in to TrustVault
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-xl">
        <h1 className="text-2xl font-bold text-white">Verify email address</h1>
        <p className="mt-1 text-sm text-slate-400">
          Mailbox ownership is verified by the backend via OTP before accessing
          TrustVault.
        </p>

        {tokenVerification.attempted && tokenVerification.error && (
          <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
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
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {sendState.error}
            </p>
          )}

          {sendState.success && (
            <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              {sendState.success}
            </p>
          )}

          <button
            type="submit"
            disabled={isSending}
            className="w-full rounded-lg bg-sky-500 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
          >
            {isSending
              ? "Sending..."
              : sendState.success
                ? "Resend verification code"
                : "Send verification link"}
          </button>
        </form>

        {sendState.success && (
          <>
            <div className="my-6 border-t border-slate-800" />

            <form action={otpAction} className="space-y-4">
              <input
                type="hidden"
                name="email"
                value={sendState.sentEmail || email}
              />

              <div>
                <label
                  htmlFor="otp"
                  className="block text-xs font-medium text-slate-300"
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
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm tracking-widest text-white placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
              </div>

              {otpState.error && (
                <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {otpState.error}
                </p>
              )}

              <button
                type="submit"
                disabled={isVerifyingOtp}
                className="w-full rounded-lg border border-emerald-500/40 bg-emerald-500/15 py-2.5 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
              >
                {isVerifyingOtp ? "Verifying code..." : "Verify code"}
              </button>
            </form>
          </>
        )}

        <p className="mt-6 text-center text-xs text-slate-400">
          <Link href="/auth/sign-in" className="text-sky-400 hover:underline">
            Back to Sign in
          </Link>{" "}
          •{" "}
          <Link href="/auth/sign-up" className="text-sky-400 hover:underline">
            Create account
          </Link>
        </p>
      </div>
    </main>
  );
}
