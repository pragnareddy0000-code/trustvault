"use client";

import { useState } from "react";

interface CheckEmailResponse {
  email: string;
  genuine: boolean;
  reason?: string;
}

export function VerifyEmailField({
  defaultValue = "",
  value,
  onEmailChange,
  showInboxLink = true,
}: {
  defaultValue?: string;
  value?: string;
  onEmailChange?: (next: string) => void;
  showInboxLink?: boolean;
}) {
  const [internalEmail, setInternalEmail] = useState(defaultValue);
  const email = value !== undefined ? value : internalEmail;
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function handleCheckClick() {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!email.trim()) {
      setErrorMsg("Enter an email address first.");
      return;
    }

    setChecking(true);
    try {
      const res = await fetch("/api/check-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        setErrorMsg("Could not check email right now.");
        return;
      }
      const data = (await res.json()) as CheckEmailResponse;
      if (!data.genuine) {
        setErrorMsg(data.reason || "This is a fake email ID.");
        return;
      }
      setStatusMsg(
        "Email domain looks valid. Click Create account below to receive your verification code."
      );
    } catch {
      setErrorMsg("Network error while checking email.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor="email"
          className="block text-[13px] font-medium text-[#111111]"
        >
          Email
        </label>
        {showInboxLink && (
          <button
            type="button"
            onClick={handleCheckClick}
            disabled={checking}
            className="text-[12px] font-semibold text-[#2B2644] hover:underline disabled:opacity-50"
          >
            {checking ? "Checking..." : "Verify email"}
          </button>
        )}
      </div>

      <input
        id="email"
        name="email"
        type="email"
        required
        value={email}
        onChange={(e) => {
          const next = e.target.value;
          if (value === undefined) {
            setInternalEmail(next);
          }
          onEmailChange?.(next);
          if (errorMsg) {
            setErrorMsg(null);
          }
          if (statusMsg) {
            setStatusMsg(null);
          }
        }}
        autoComplete="email"
        placeholder="you@example.com"
        className="tv-input mt-1.5"
      />

      {errorMsg && (
        <p className="mt-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]">
          {errorMsg}
        </p>
      )}

      {statusMsg && (
        <p className="mt-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-[12px] text-[#15803D]">
          {statusMsg}
        </p>
      )}
    </div>
  );
}
