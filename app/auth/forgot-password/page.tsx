"use client";

import { useActionState } from "react";
import Link from "next/link";
import {
  requestPasswordResetAction,
  type ForgotPasswordState,
} from "./actions";

const initialState: ForgotPasswordState = { error: null, success: null };

export default function ForgotPasswordPage() {
  const [state, formAction, isPending] = useActionState(
    requestPasswordResetAction,
    initialState
  );

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <div className="dash-panel p-8">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">
          Reset your password
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Enter your account email and we will send you a password reset link.
        </p>

        <form action={formAction} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              className="dash-input mt-1"
            />
          </div>

          {state.error && (
            <p className="rounded-[10px] border border-[var(--accent-red)]/40 bg-[var(--accent-red)]/10 px-3 py-2 text-xs text-[var(--accent-red)]">
              {state.error}
            </p>
          )}

          {state.success && (
            <div className="space-y-2 rounded-[10px] border border-[var(--accent-teal)]/40 bg-[var(--accent-teal-dim)] px-3 py-2 text-xs text-[var(--accent-teal)]">
              <p>{state.success}</p>
              <Link
                href={`/auth/reset-password${state.sentEmail ? `?email=${encodeURIComponent(state.sentEmail)}` : ""}`}
                className="inline-block font-medium underline"
              >
                Have a reset code? Enter code &amp; new password
              </Link>
            </div>
          )}

          <button
            type="submit"
            disabled={isPending}
            className="dash-pill-teal w-full py-2.5"
          >
            {isPending ? "Sending reset link..." : "Send reset link"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
          Remembered your password?{" "}
          <Link
            href="/auth/sign-in"
            className="text-[var(--accent-teal)] hover:underline"
          >
            Back to Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
