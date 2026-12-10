"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface CheckEmailResponse {
  email: string;
  genuine: boolean;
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
  const router = useRouter();
  const [internalEmail, setInternalEmail] = useState(defaultValue);
  const email = value !== undefined ? value : internalEmail;
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleVerifyClick() {
    setErrorMsg(null);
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
        setErrorMsg("Could not verify email right now.");
        return;
      }
      const data = (await res.json()) as CheckEmailResponse;
      if (!data.genuine) {
        setErrorMsg("This is a fake email ID.");
        return;
      }
      router.push(
        `/auth/verify-email?email=${encodeURIComponent(data.email)}`
      );
    } catch {
      setErrorMsg("Network error while verifying email.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor="email"
          className="block text-xs font-medium text-slate-300"
        >
          Email
        </label>
        {showInboxLink && (
          <button
            type="button"
            onClick={handleVerifyClick}
            disabled={checking}
            className="text-xs font-medium text-sky-400 hover:underline disabled:opacity-50"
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
        }}
        autoComplete="email"
        placeholder="you@example.com"
        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
      />

      {errorMsg && (
        <p className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
