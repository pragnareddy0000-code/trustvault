"use client";

import { useActionState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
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
      <AuthShell
        title="Password updated"
        subtitle="Your TrustVault password has been reset successfully."
      >
        <Link href="/auth/sign-in" className="tv-btn-primary w-full">
          Sign in with new password
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Choose a new password"
      subtitle={
        initialToken
          ? "Enter a new password for your TrustVault account."
          : "Enter the reset code from your email and choose a new password."
      }
      footer={
        <p>
          <Link
            href="/auth/forgot-password"
            className="font-semibold text-[#2B2644] hover:underline"
          >
            Request another reset code
          </Link>{" "}
          ·{" "}
          <Link
            href="/auth/sign-in"
            className="font-semibold text-[#2B2644] hover:underline"
          >
            Sign in
          </Link>
        </p>
      }
    >
      {initialError && (
        <div className="mb-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]">
          The password reset link is invalid or has expired ({initialError}).{" "}
          <Link href="/auth/forgot-password" className="font-medium underline">
            Request a new link
          </Link>
          .
        </div>
      )}

      <form action={formAction} className="space-y-4">
        {initialToken ? (
          <input type="hidden" name="token" value={initialToken} />
        ) : (
          <>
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
                defaultValue={defaultEmail}
                autoComplete="email"
                placeholder="you@example.com"
                className="tv-input mt-1.5"
              />
            </div>

            <div>
              <label
                htmlFor="otp"
                className="block text-[13px] font-medium text-[#111111]"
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
                className="tv-input mt-1.5 font-mono tracking-widest"
              />
            </div>
          </>
        )}

        <div>
          <label
            htmlFor="newPassword"
            className="block text-[13px] font-medium text-[#111111]"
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
            className="tv-input mt-1.5"
          />
        </div>

        <div>
          <label
            htmlFor="confirmPassword"
            className="block text-[13px] font-medium text-[#111111]"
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

        <button
          type="submit"
          disabled={isPending}
          className="tv-btn-primary w-full"
        >
          {isPending ? "Updating password..." : "Update password"}
        </button>
      </form>
    </AuthShell>
  );
}
