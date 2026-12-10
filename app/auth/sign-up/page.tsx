"use client";

import { useActionState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { VerifyEmailField } from "@/components/VerifyEmailField";
import type { AuthActionState } from "../sign-in/actions";
import { signUpWithEmail } from "./actions";

const initialState: AuthActionState = { error: null };

export default function SignUpPage() {
  const [state, formAction, isPending] = useActionState(
    signUpWithEmail,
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
          Create TrustVault Account
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Register to upload and share documents securely.
        </p>

        <form action={formAction} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="name"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Full name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              autoComplete="name"
              className="dash-input mt-1"
            />
          </div>

          <VerifyEmailField />

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Password (min 8 characters)
            </label>
            <input
              id="password"
              name="password"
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
            {isPending ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
          Already registered?{" "}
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
