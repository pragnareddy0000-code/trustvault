"use client";

import { useActionState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { signInWithEmail, type AuthActionState } from "./actions";

const initialState: AuthActionState = { error: null };

export default function SignInPage() {
  const [state, formAction, isPending] = useActionState(
    signInWithEmail,
    initialState
  );

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <div className="dash-panel p-8">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-teal)]">
          <ShieldCheck size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>TrustVault</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
          Sign in to TrustVault
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Access your private documents and shared vault.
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
              className="dash-input mt-1"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="password"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Password
              </label>
              <Link
                href="/auth/forgot-password"
                className="text-xs text-[var(--accent-teal)] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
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
            {isPending ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
          Need an account?{" "}
          <Link
            href="/auth/sign-up"
            className="text-[var(--accent-teal)] hover:underline"
          >
            Create one
          </Link>
        </p>
      </div>
    </main>
  );
}
