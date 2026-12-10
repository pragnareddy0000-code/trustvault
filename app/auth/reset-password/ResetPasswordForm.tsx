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
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-xl">
          <h1 className="text-2xl font-bold text-white">Password updated</h1>
          <p className="mt-2 text-sm text-emerald-300">
            Your TrustVault password has been reset successfully.
          </p>
          <Link
            href="/auth/sign-in"
            className="mt-6 block w-full rounded-lg bg-sky-500 py-2.5 text-center text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            Sign in with new password
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-xl">
        <h1 className="text-2xl font-bold text-white">Choose a new password</h1>
        <p className="mt-1 text-sm text-slate-400">
          {initialToken
            ? "Enter a new password for your TrustVault account."
            : "Enter the reset code from your email and choose a new password."}
        </p>

        {initialError && (
          <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            The password reset link is invalid or has expired ({initialError}).{" "}
            <Link
              href="/auth/forgot-password"
              className="underline hover:text-red-200"
            >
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
                  className="block text-xs font-medium text-slate-300"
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
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="otp"
                  className="block text-xs font-medium text-slate-300"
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
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm tracking-widest text-white placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </>
          )}

          <div>
            <label
              htmlFor="newPassword"
              className="block text-xs font-medium text-slate-300"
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
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              className="block text-xs font-medium text-slate-300"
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
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
            />
          </div>

          {state.error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {state.error}
            </p>
          )}

          <button
            type="submit"
            disabled={isPending}
            className="w-full rounded-lg bg-sky-500 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
          >
            {isPending ? "Updating password..." : "Update password"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-400">
          <Link
            href="/auth/forgot-password"
            className="text-sky-400 hover:underline"
          >
            Request another reset code
          </Link>{" "}
          •{" "}
          <Link href="/auth/sign-in" className="text-sky-400 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
