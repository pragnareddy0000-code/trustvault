"use client";

import { useActionState } from "react";
import Link from "next/link";
import { resetPasswordAction, type ResetPasswordState } from "./actions";

const initialState: ResetPasswordState = { error: null, success: false };

export function ResetPasswordForm({
  initialToken,
  defaultEmail,
  initialError,
}: {
  initialToken: string;
  defaultEmail: string;
  initialError: string | null;
}) {
  const [state, formAction, isPending] = useActionState(
    resetPasswordAction,
    initialState
  );

  if (state.success) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
        <div className="dash-panel p-8">
          <h1 className="text-2xl font-bold text-[var(--accent-teal)]">
            Password updated
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Your TrustVault password has been reset successfully.
          </p>
          <Link
            href="/auth/sign-in"
            className="dash-pill-teal mt-6 w-full py-2.5"
          >
            Sign in with new password
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <div className="dash-panel p-8">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">
          Choose a new password
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          {initialToken
            ? "Enter a new password for your TrustVault account."
            : "Enter the reset code from your email and choose a new password."}
        </p>

        {initialError && (
          <div className="mt-4 rounded-[10px] border border-[var(--accent-red)]/40 bg-[var(--accent-red)]/10 px-3 py-2 text-xs text-[var(--accent-red)]">
            The password reset link is invalid or has expired ({initialError}).{" "}
            <Link href="/auth/forgot-password" className="underline">
              Request a new link
            </Link>
            .
          </div>
        )}

        <form action={formAction} className="mt-6 space-y-4">
          {initialToken ? (
            <input type="hidden" name="token" value={initialToken} />
          ) : (
            <>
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
                  defaultValue={defaultEmail}
                  autoComplete="email"
                  placeholder="you@example.com"
                  className="dash-input mt-1"
                />
              </div>

              <div>
                <label
                  htmlFor="otp"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Reset code (from your email)
                </label>
                <input
                  id="otp"
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  placeholder="Paste the 6-digit code"
                  className="dash-input mt-1 font-mono tracking-widest"
                />
              </div>
            </>
          )}

          <div>
            <label
              htmlFor="newPassword"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              New password (min 8 characters)
            </label>
            <input
              id="newPassword"
              name="newPassword"
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
              className="dash-input mt-1"
            />
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Confirm new password
            </label>
            <input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
              className="dash-input mt-1"
            />
          </div>

          {state.error && (
            <p className="rounded-[10px] border border-[var(--accent-red)]/40 bg-[var(--accent-red)]/10 px-3 py-2 text-xs text-[var(--accent-red)]">
              {state.error}
            </p>
          )}

          <button
            type="submit"
            disabled={isPending}
            className="dash-pill-teal w-full py-2.5"
          >
            {isPending ? "Updating password..." : "Update password"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
          <Link
            href="/auth/forgot-password"
            className="text-[var(--accent-teal)] hover:underline"
          >
            Request another reset code
          </Link>{" "}
          ·{" "}
          <Link
            href="/auth/sign-in"
            className="text-[var(--accent-teal)] hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
