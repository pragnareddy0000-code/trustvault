"use client";

import { useActionState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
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
    <AuthShell
      title="Reset your password"
      subtitle="Enter your account email and we will send you a password reset link."
      footer={
        <p>
          Remembered your password?{" "}
          <Link
            href="/auth/sign-in"
            className="font-semibold text-[#2B2644] hover:underline"
          >
            Back to Sign in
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
            placeholder="you@example.com"
            className="tv-input mt-1.5"
          />
        </div>

        {state.error && (
          <p
            role="alert"
            className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]"
          >
            {state.error}
          </p>
        )}

        {state.success && (
          <div className="space-y-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2.5 text-[12px] text-[#15803D]">
            <p>{state.success}</p>
            <Link
              href={`/auth/reset-password${state.sentEmail ? `?email=${encodeURIComponent(state.sentEmail)}` : ""}`}
              className="inline-block font-semibold underline"
            >
              Have a reset code? Enter code &amp; new password
            </Link>
          </div>
        )}

        <button
          type="submit"
          disabled={isPending}
          className="tv-btn-primary w-full"
        >
          {isPending ? "Sending reset link..." : "Send reset link"}
        </button>
      </form>
    </AuthShell>
  );
}
