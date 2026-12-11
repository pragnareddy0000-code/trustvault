"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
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

function getInitialSendState(params: {
  defaultEmail: string;
  initialSent: boolean;
  initialMethod: "otp" | "link";
  initialSendError: string | null;
}): SendVerificationState {
  if (!params.initialSent) {
    return {
      error: params.initialSendError,
      success: null,
      sentEmail: undefined,
    };
  }
  return {
    error: params.initialSendError,
    success:
      params.initialMethod === "link"
        ? "A verification link has been sent to your email."
        : "A 6-digit verification code (OTP) has been sent to your email.",
    sentEmail: params.defaultEmail,
  };
}

function VerifiedSuccessCard() {
  return (
    <AuthShell
      title="Email verified"
      subtitle="Your email address has been verified. You can now sign in to TrustVault."
    >
      <Link href="/auth/sign-in" className="tv-btn-primary w-full">
        Sign in to TrustVault
      </Link>
    </AuthShell>
  );
}

function SendVerificationCodeForm({
  email,
  onEmailChange,
  sendAction,
  sendState,
  isSending,
}: {
  email: string;
  onEmailChange: (next: string) => void;
  sendAction: (payload: FormData) => void;
  sendState: SendVerificationState;
  isSending: boolean;
}) {
  const buttonLabel = isSending
    ? "Sending..."
    : sendState.success
      ? "Resend verification code"
      : "Send verification code";

  return (
    <form action={sendAction} className="space-y-4">
      <VerifyEmailField
        value={email}
        onEmailChange={onEmailChange}
        showInboxLink={false}
      />

      {sendState.error && (
        <p
          role="alert"
          className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]"
        >
          {sendState.error}
        </p>
      )}

      {sendState.success && (
        <p className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-[12px] text-[#15803D]">
          {sendState.success}
        </p>
      )}

      <button
        type="submit"
        disabled={isSending}
        className="tv-btn-primary w-full"
      >
        {buttonLabel}
      </button>
    </form>
  );
}

function OtpCodeConfirmForm({
  targetEmail,
  otpAction,
  otpError,
  isVerifyingOtp,
}: {
  targetEmail: string;
  otpAction: (payload: FormData) => void;
  otpError: string | null;
  isVerifyingOtp: boolean;
}) {
  return (
    <>
      <div className="my-6 border-t border-[#E5E7EB]" />

      <form action={otpAction} className="space-y-4">
        <input type="hidden" name="email" value={targetEmail} />

        <div>
          <label
            htmlFor="otp"
            className="block text-[13px] font-medium text-[#111111]"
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
            className="tv-input mt-1.5 font-mono tracking-widest"
          />
        </div>

        {otpError && (
          <p
            role="alert"
            className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]"
          >
            {otpError}
          </p>
        )}

        <button
          type="submit"
          disabled={isVerifyingOtp}
          className="tv-btn-secondary w-full"
        >
          {isVerifyingOtp ? "Verifying code..." : "Verify code"}
        </button>
      </form>
    </>
  );
}

export function VerifyEmailForm({
  defaultEmail,
  initialSent,
  initialMethod = "otp",
  initialSendError = null,
  tokenVerification,
}: {
  defaultEmail: string;
  initialSent: boolean;
  initialMethod?: "otp" | "link";
  initialSendError?: string | null;
  tokenVerification: {
    attempted: boolean;
    verified: boolean;
    error: string | null;
  };
}) {
  const [email, setEmail] = useState(defaultEmail);
  const [sendState, sendAction, isSending] = useActionState(
    sendVerificationEmailAction,
    getInitialSendState({
      defaultEmail,
      initialSent,
      initialMethod,
      initialSendError,
    })
  );
  const [otpState, otpAction, isVerifyingOtp] = useActionState(
    verifyEmailCodeAction,
    initialOtpState
  );

  const isVerified =
    (tokenVerification.attempted && tokenVerification.verified) ||
    otpState.verified;

  if (isVerified) {
    return <VerifiedSuccessCard />;
  }

  const showOtpForm = Boolean(sendState.success || defaultEmail);

  return (
    <AuthShell
      title="Verify email address"
      subtitle="Verify your mailbox via 6-digit OTP before accessing TrustVault."
      footer={
        <p>
          <Link
            href="/auth/sign-in"
            className="font-semibold text-[#2B2644] hover:underline"
          >
            Back to Sign in
          </Link>{" "}
          ·{" "}
          <Link
            href="/auth/sign-up"
            className="font-semibold text-[#2B2644] hover:underline"
          >
            Create account
          </Link>
        </p>
      }
    >
      {tokenVerification.attempted && tokenVerification.error && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]"
        >
          Verification link failed: {tokenVerification.error}
        </p>
      )}

      <SendVerificationCodeForm
        email={email}
        onEmailChange={setEmail}
        sendAction={sendAction}
        sendState={sendState}
        isSending={isSending}
      />

      {showOtpForm && (
        <OtpCodeConfirmForm
          targetEmail={sendState.sentEmail || email}
          otpAction={otpAction}
          otpError={otpState.error}
          isVerifyingOtp={isVerifyingOtp}
        />
      )}
    </AuthShell>
  );
}
