"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  requestSignupVerificationAction,
  verifySignupOtpAction,
} from "./actions";

export function useSignUpVerification() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [isSendingCode, startSendingCode] = useTransition();
  const [isCheckingCode, startCheckingCode] = useTransition();
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const normalizedEmail = email.trim().toLowerCase();
  const emailVerified =
    verifiedEmail !== null && verifiedEmail === normalizedEmail;
  const codeSent = otpSentTo !== null && otpSentTo === normalizedEmail;

  useEffect(() => {
    if (emailVerified) {
      passwordInputRef.current?.focus();
    }
  }, [emailVerified]);

  function handleNameChange(next: string) {
    setName(next);
    if (verifyError) setVerifyError(null);
  }

  function handleEmailChange(next: string) {
    setEmail(next);
    const nextNorm = next.trim().toLowerCase();
    if (verifiedEmail !== nextNorm) setVerifiedEmail(null);
    if (otpSentTo !== nextNorm) {
      setOtpSentTo(null);
      setOtp("");
    }
    setVerifyError(null);
    setVerifyMessage(null);
  }

  function handleOtpChange(next: string) {
    setOtp(next);
    if (verifyError) setVerifyError(null);
  }

  function requestVerification() {
    setVerifyError(null);
    setVerifyMessage(null);
    if (!name.trim()) {
      setVerifyError("Please enter your full name first.");
      return;
    }
    if (!normalizedEmail) {
      setVerifyError("Please enter an email address first.");
      return;
    }

    startSendingCode(async () => {
      const fd = new FormData();
      fd.set("name", name.trim());
      fd.set("email", normalizedEmail);
      const res = await requestSignupVerificationAction(
        { ok: false, email: null, message: null, error: null },
        fd
      );
      if (!res.ok) {
        setVerifyError(res.error || "Could not verify email.");
        return;
      }
      if (res.alreadyVerified) {
        setVerifiedEmail(normalizedEmail);
        setOtpSentTo(null);
        setVerifyMessage(res.message);
        return;
      }
      setOtpSentTo(normalizedEmail);
      setVerifiedEmail(null);
      setOtp("");
      setVerifyMessage(
        res.message || `A verification code has been sent to ${normalizedEmail}.`
      );
    });
  }

  function verifyOtp() {
    setVerifyError(null);
    if (!otp.trim()) {
      setVerifyError("Enter the 6-digit verification code from your email.");
      return;
    }

    startCheckingCode(async () => {
      const fd = new FormData();
      fd.set("email", normalizedEmail);
      fd.set("otp", otp.trim());
      const res = await verifySignupOtpAction(
        { verified: false, email: null, error: null },
        fd
      );
      if (!res.verified) {
        setVerifyError(res.error || "Invalid verification code.");
        return;
      }
      setVerifiedEmail(normalizedEmail);
      setOtpSentTo(null);
      setOtp("");
      setVerifyMessage(
        "Email verified. You can now enter your password below to create your account."
      );
    });
  }

  return {
    name,
    email,
    otp,
    emailVerified,
    codeSent,
    verifyMessage,
    verifyError,
    setVerifyError,
    isSendingCode,
    isCheckingCode,
    passwordInputRef,
    handleNameChange,
    handleEmailChange,
    handleOtpChange,
    requestVerification,
    verifyOtp,
  };
}
