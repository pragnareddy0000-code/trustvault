"use client";

import { useActionState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import type { AuthActionState } from "../sign-in/actions";
import { signUpWithEmail } from "./actions";
import {
  SignUpEmailField,
  SignUpOtpBox,
  SignUpPasswordSection,
} from "./SignUpSections";
import { useSignUpVerification } from "./useSignUpVerification";

const initialState: AuthActionState = { error: null };

export default function SignUpPage() {
  const [state, formAction, isCreating] = useActionState(
    signUpWithEmail,
    initialState
  );
  const v = useSignUpVerification();

  return (
    <AuthShell
      title="Create TrustVault account"
      subtitle="Verify your email address and set up your personal vault."
      footer={
        <p>
          Already registered?{" "}
          <Link
            href="/auth/sign-in"
            className="font-semibold text-[#2B2644] hover:underline"
          >
            Sign in
          </Link>
        </p>
      }
    >
      <form
        action={formAction}
        onSubmit={(e) => {
          if (!v.emailVerified) {
            e.preventDefault();
            v.setVerifyError(
              "Verify your email address first before creating an account."
            );
          }
        }}
        className="space-y-4"
      >
        <div>
          <label
            htmlFor="name"
            className="block text-[13px] font-medium text-[#111111]"
          >
            Full name
          </label>
          <input
            id="name"
            name="name"
            type="text"
            required
            value={v.name}
            onChange={(e) => v.handleNameChange(e.target.value)}
            autoComplete="name"
            placeholder="Your full name"
            className="tv-input mt-1.5"
          />
        </div>

        <SignUpEmailField
          email={v.email}
          emailVerified={v.emailVerified}
          codeSent={v.codeSent}
          isSendingCode={v.isSendingCode}
          isCheckingCode={v.isCheckingCode}
          onEmailChange={v.handleEmailChange}
          onVerifyClick={v.requestVerification}
        />

        {v.codeSent && !v.emailVerified && (
          <SignUpOtpBox
            otp={v.otp}
            isCheckingCode={v.isCheckingCode}
            onOtpChange={v.handleOtpChange}
            onVerifyOtp={v.verifyOtp}
          />
        )}

        {v.verifyError && (
          <p
            role="alert"
            className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]"
          >
            {v.verifyError}
          </p>
        )}

        {v.verifyMessage && (
          <p className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-[12px] text-[#15803D]">
            {v.verifyMessage}
          </p>
        )}

        {v.emailVerified && (
          <SignUpPasswordSection
            passwordInputRef={v.passwordInputRef}
            serverError={state.error}
            isCreating={isCreating}
          />
        )}
      </form>
    </AuthShell>
  );
}
