"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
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
  const [email, setEmail] = useState(defaultEmail);
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [rejectedPasswords, setRejectedPasswords] = useState<string[]>([]);

  const [state, formAction, isPending] = useActionState(
    async (prevState: ResetPasswordState, formData: FormData) => {
      const triedPassword = String(formData.get("newPassword") || "");
      const nextState = await resetPasswordAction(prevState, formData);
      if (nextState.sameAsPrevious && triedPassword) {
        setRejectedPasswords((prev) =>
          prev.includes(triedPassword) ? prev : [...prev, triedPassword]
        );
      }
      return nextState;
    },
    initialState
  );

  const isSameAsRejected =
    newPassword.length > 0 && rejectedPasswords.includes(newPassword);
  const hasMismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;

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
                value={email}
                onChange={(e) => setEmail(e.target.value)}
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
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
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
          <div className="relative mt-1.5">
            <input
              id="newPassword"
              name="newPassword"
              type={showNewPassword ? "text" : "password"}
              minLength={8}
              maxLength={128}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              aria-invalid={isSameAsRejected}
              className={`tv-input pr-11 ${
                isSameAsRejected ? "border-[#DC2626] focus:border-[#DC2626]" : ""
              }`}
            />
            <button
              type="button"
              onClick={() => setShowNewPassword((prev) => !prev)}
              aria-label={showNewPassword ? "Hide new password" : "Show new password"}
              className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F5F5] hover:text-[#111111]"
            >
              {showNewPassword ? (
                <EyeOff size={15} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Eye size={15} strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>
          {isSameAsRejected && (
            <p role="alert" className="mt-1.5 text-[12px] font-medium text-[#DC2626]">
              Password is the same as your previous password. Please type another new password.
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="confirmPassword"
            className="block text-[13px] font-medium text-[#111111]"
          >
            Confirm new password
          </label>
          <div className="relative mt-1.5">
            <input
              id="confirmPassword"
              name="confirmPassword"
              type={showConfirmPassword ? "text" : "password"}
              minLength={8}
              maxLength={128}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              aria-invalid={hasMismatch}
              className="tv-input pr-11"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={
                showConfirmPassword
                  ? "Hide confirm password"
                  : "Show confirm password"
              }
              className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F5F5] hover:text-[#111111]"
            >
              {showConfirmPassword ? (
                <EyeOff size={15} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Eye size={15} strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>
          {hasMismatch && (
            <p className="mt-1.5 text-[12px] text-[#DC2626]">
              Passwords do not match.
            </p>
          )}
        </div>

        {state.error && !isSameAsRejected && (
          <p
            role="alert"
            className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]"
          >
            {state.error}
          </p>
        )}

        <button
          type="submit"
          disabled={isPending || isSameAsRejected || hasMismatch}
          className="tv-btn-primary w-full"
        >
          {isPending ? "Updating password..." : "Update password"}
        </button>
      </form>
    </AuthShell>
  );
}
