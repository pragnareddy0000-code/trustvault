"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";
import { signInWithEmail, type AuthActionState } from "./actions";

const initialState: AuthActionState = { error: null };

export default function SignInPage() {
  const [state, formAction, isPending] = useActionState(
    signInWithEmail,
    initialState
  );
  const [showPassword, setShowPassword] = useState(false);

  return (
    <AuthShell
      title="Sign in to TrustVault"
      subtitle="Access your private documents and shared vault."
      footer={
        <p>
          Need an account?{" "}
          <Link
            href="/auth/sign-up"
            className="font-semibold text-[#2B2644] hover:underline"
          >
            Create one
          </Link>
        </p>
      }
    >
      <form action={formAction} className="space-y-4">
        <div>
          <label
            htmlFor="email"
            className="block text-[13px] font-medium text-[#111111]"
          >
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@company.com"
            className="tv-input mt-1.5"
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="password"
              className="block text-[13px] font-medium text-[#111111]"
            >
              Password
            </label>
            <Link
              href="/auth/forgot-password"
              className="text-[12px] font-medium text-[#2B2644] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative mt-1.5">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              className="tv-input pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F5F5] hover:text-[#111111]"
            >
              {showPassword ? (
                <EyeOff size={15} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Eye size={15} strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {state.error && (
          <p
            role="alert"
            className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]"
          >
            {state.error}
          </p>
        )}

        <button
          type="submit"
          disabled={isPending}
          className="tv-btn-primary w-full"
        >
          {isPending ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </AuthShell>
  );
}
