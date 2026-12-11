"use client";

import { useState, type RefObject } from "react";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";

function getVerifyActionLabel(isSending: boolean, codeSent: boolean): string {
  if (isSending) {
    return codeSent ? "Resending code..." : "Sending code...";
  }
  return codeSent ? "Resend code" : "Verify email";
}

export function SignUpEmailField({
  email,
  emailVerified,
  codeSent,
  isSendingCode,
  isCheckingCode,
  onEmailChange,
  onVerifyClick,
}: {
  email: string;
  emailVerified: boolean;
  codeSent: boolean;
  isSendingCode: boolean;
  isCheckingCode: boolean;
  onEmailChange: (next: string) => void;
  onVerifyClick: () => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor="email"
          className="block text-[13px] font-medium text-[#111111]"
        >
          Email address
        </label>

        {emailVerified ? (
          <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#15803D]">
            <CheckCircle2 size={13} strokeWidth={2} aria-hidden="true" />
            <span>Verified</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={onVerifyClick}
            disabled={isSendingCode || isCheckingCode}
            className="text-[12px] font-semibold text-[#2B2644] hover:underline disabled:opacity-50"
          >
            {getVerifyActionLabel(isSendingCode, codeSent)}
          </button>
        )}
      </div>

      <input
        id="email"
        name="email"
        type="email"
        required
        value={email}
        onChange={(e) => onEmailChange(e.target.value)}
        autoComplete="email"
        placeholder="you@example.com"
        className="tv-input mt-1.5"
      />
    </div>
  );
}

export function SignUpOtpBox({
  otp,
  isCheckingCode,
  onOtpChange,
  onVerifyOtp,
}: {
  otp: string;
  isCheckingCode: boolean;
  onOtpChange: (next: string) => void;
  onVerifyOtp: () => void;
}) {
  return (
    <div className="space-y-2.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
      <div>
        <label
          htmlFor="signup-otp"
          className="block text-[12px] font-medium text-[#111111]"
        >
          Verification code (OTP)
        </label>
        <div className="mt-1.5 flex items-center gap-2">
          <input
            id="signup-otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={12}
            value={otp}
            onChange={(e) => onOtpChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onVerifyOtp();
              }
            }}
            placeholder="6-digit code"
            className="tv-input font-mono tracking-widest"
          />
          <button
            type="button"
            onClick={onVerifyOtp}
            disabled={isCheckingCode}
            className="tv-btn-primary shrink-0 px-4 text-[12px]"
          >
            {isCheckingCode ? "Verifying..." : "Verify code"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SignUpPasswordSection({
  passwordInputRef,
  serverError,
  isCreating,
}: {
  passwordInputRef: RefObject<HTMLInputElement | null>;
  serverError: string | null;
  isCreating: boolean;
}) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <>
      <div>
        <label
          htmlFor="password"
          className="block text-[13px] font-medium text-[#111111]"
        >
          Password (min 8 characters)
        </label>

        <div className="relative mt-1.5">
          <input
            ref={passwordInputRef}
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            minLength={8}
            required
            autoComplete="new-password"
            placeholder="Choose a strong password"
            className="tv-input pr-10"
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

      {serverError && (
        <p
          role="alert"
          className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]"
        >
          {serverError}
        </p>
      )}

      <button
        type="submit"
        disabled={isCreating}
        className="tv-btn-primary w-full"
      >
        {isCreating ? "Creating account..." : "Create account"}
      </button>
    </>
  );
}
