"use client";

import {
  useCallback,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { useLiveSync } from "@/components/RealtimeProvider";
import type {
  AccountStats,
  SafeActivityItem,
  SafeSessionItem,
} from "@/lib/profile/service";
import {
  changePasswordAction,
  revokeOtherSessionsAction,
  revokeSingleSessionAction,
  updateNameAction,
} from "./actions";

interface ProfileClientProps {
  initialName: string;
  email: string;
  role: "user" | "admin";
  lastLoginAt: string | null;
  initialStats: AccountStats;
  initialActivity: SafeActivityItem[];
  initialSessions: SafeSessionItem[];
  sessionsError: string | null;
}

const emptySubscribe = () => () => {};
function useIsHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatRelativeTime(iso: string, nowMs: number): string {
  const diffSec = Math.floor((nowMs - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function getPasswordStrength(password: string): {
  label: string;
  tone: string;
} {
  if (!password) {
    return {
      label: "Use 10–128 characters with mixed case, numbers, and symbols.",
      tone: "text-slate-400",
    };
  }
  if (password.length < 10) {
    return {
      label: `Too short (${password.length}/10 minimum characters).`,
      tone: "text-red-300",
    };
  }

  let variety = 0;
  if (/[a-z]/.test(password)) variety += 1;
  if (/[A-Z]/.test(password)) variety += 1;
  if (/[0-9]/.test(password)) variety += 1;
  if (/[^A-Za-z0-9]/.test(password)) variety += 1;

  if (password.length >= 14 && variety >= 3) {
    return { label: "Strength: Strong", tone: "text-emerald-300" };
  }
  if (variety >= 2) {
    return {
      label: "Strength: Fair (add symbols or extra length to strengthen)",
      tone: "text-amber-300",
    };
  }
  return {
    label: "Strength: Weak (mix uppercase, numbers, and symbols)",
    tone: "text-amber-300",
  };
}

function formatActionLabel(action: string): string {
  switch (action) {
    case "password_changed":
      return "Password changed";
    case "sessions_revoked":
      return "Sessions revoked";
    case "access_denied":
      return "Access denied";
    case "login_failed":
      return "Failed login";
    default:
      return action.charAt(0).toUpperCase() + action.slice(1);
  }
}

function ActivityIcon({ action }: { action: string }) {
  const icon =
    action === "upload"
      ? "↑"
      : action === "download"
        ? "↓"
        : action === "view"
          ? "◉"
          : action === "share"
            ? "⇄"
            : action === "revoke"
              ? "✕"
              : action === "delete"
                ? "⌫"
                : action === "password_changed" || action === "sessions_revoked"
                  ? "⚿"
                  : action === "access_denied" || action === "login_failed"
                    ? "!"
                    : "•";

  return (
    <span
      aria-hidden="true"
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-700 bg-slate-900 font-mono text-xs text-sky-300"
    >
      {icon}
    </span>
  );
}

function PasswordInput({
  id,
  name,
  label,
  autoComplete,
  value,
  onChange,
  minLength,
  maxLength,
  required = true,
}: {
  id: string;
  name: string;
  label: string;
  autoComplete: "current-password" | "new-password";
  value: string;
  onChange: (val: string) => void;
  minLength?: number;
  maxLength?: number;
  required?: boolean;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-slate-300">
        {label}
      </label>
      <div className="relative mt-1">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          minLength={minLength}
          maxLength={maxLength}
          required={required}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 pr-16 text-sm text-white focus:border-sky-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}

export function ProfileClient({
  initialName,
  email,
  role,
  lastLoginAt,
  initialStats,
  initialActivity,
  initialSessions,
  sessionsError,
}: ProfileClientProps) {
  const hydrated = useIsHydrated();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Account name state
  const [nameInput, setNameInput] = useState(initialName);
  const [nameError, setNameError] = useState<string | null>(null);
  const [isSavingName, setIsSavingName] = useState(false);

  // Password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [isChangingPw, setIsChangingPw] = useState(false);

  // Live stats, activity, sessions
  const [stats, setStats] = useState<AccountStats>(initialStats);
  const [activity, setActivity] =
    useState<SafeActivityItem[]>(initialActivity);
  const [sessions, setSessions] = useState<SafeSessionItem[]>(initialSessions);
  const [sessionBusyId, setSessionBusyId] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);

  const refreshProfileData = useCallback(async () => {
    const [statsRes, activityRes, sessionsRes] = await Promise.all([
      fetch("/api/me/stats", { cache: "no-store" }),
      fetch("/api/me/activity?limit=10", { cache: "no-store" }),
      fetch("/api/me/sessions", { cache: "no-store" }),
    ]);

    if (statsRes.ok) {
      const data = await statsRes.json();
      if (data.stats) setStats(data.stats);
    }
    if (activityRes.ok) {
      const data = await activityRes.json();
      if (Array.isArray(data.items)) setActivity(data.items);
    }
    if (sessionsRes.ok) {
      const data = await sessionsRes.json();
      if (Array.isArray(data.sessions)) setSessions(data.sessions);
    }
    setNowMs(Date.now());
  }, []);

  useLiveSync(refreshProfileData, {
    eventTypes: [
      "document:created",
      "document:deleted",
      "share:created",
      "share:updated",
      "share:revoked",
      "audit:created",
    ],
  });

  function validateNameClient(raw: string): string | null {
    const trimmed = raw.trim();
    if (!trimmed) return "Name is required.";
    if (trimmed.length > 80) return "Name must be 80 characters or fewer.";
    if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
      return "Name cannot contain control characters.";
    }
    if (/[<>]/.test(trimmed)) {
      return "Name cannot contain < or > characters.";
    }
    return null;
  }

  function validatePasswordClient(): string | null {
    if (!currentPassword) return "Current password is required.";
    if (newPassword.length < 10) {
      return "New password must be at least 10 characters.";
    }
    if (newPassword.length > 128) {
      return "New password must be 128 characters or fewer.";
    }
    if (newPassword === currentPassword) {
      return "New password must differ from current password.";
    }
    if (confirmPassword !== newPassword) {
      return "Confirmation password does not match.";
    }
    return null;
  }

  async function handleNameSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const validationErr = validateNameClient(nameInput);
    if (validationErr) {
      setNameError(validationErr);
      return;
    }

    setNameError(null);
    setIsSavingName(true);
    try {
      const formData = new FormData();
      formData.set("name", nameInput);
      const res = await updateNameAction(
        { error: null, success: null },
        formData
      );
      if (res.error) {
        setNameError(res.error);
        setToast({ type: "error", message: res.error });
      } else if (res.success) {
        if (typeof res.name === "string") setNameInput(res.name);
        setToast({ type: "success", message: res.success });
      }
    } catch {
      const msg = "Failed to update name.";
      setNameError(msg);
      setToast({ type: "error", message: msg });
    } finally {
      setIsSavingName(false);
    }
  }

  async function handlePasswordSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const validationErr = validatePasswordClient();
    if (validationErr) {
      setPwError(validationErr);
      return;
    }

    setPwError(null);
    setIsChangingPw(true);
    try {
      const formData = new FormData();
      formData.set("currentPassword", currentPassword);
      formData.set("newPassword", newPassword);
      formData.set("confirmPassword", confirmPassword);
      const res = await changePasswordAction(
        { error: null, success: null },
        formData
      );
      if (res.error) {
        setPwError(res.error);
        setToast({ type: "error", message: res.error });
      } else if (res.success) {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setToast({ type: "success", message: res.success });
        await refreshProfileData();
      }
    } catch {
      const msg = "Failed to change password.";
      setPwError(msg);
      setToast({ type: "error", message: msg });
    } finally {
      setIsChangingPw(false);
    }
  }

  async function handleRevokeOne(sessionId: string) {
    setSessionBusyId(sessionId);
    try {
      const res = await revokeSingleSessionAction(sessionId);
      if (res.error) {
        setToast({ type: "error", message: res.error });
      } else {
        setToast({
          type: "success",
          message: res.success || "Device signed out.",
        });
        await refreshProfileData();
      }
    } finally {
      setSessionBusyId(null);
    }
  }

  async function handleRevokeOthers() {
    setRevokingAll(true);
    try {
      const res = await revokeOtherSessionsAction();
      if (res.error) {
        setToast({ type: "error", message: res.error });
      } else {
        setToast({
          type: "success",
          message: res.success || "Other devices signed out.",
        });
        await refreshProfileData();
      }
    } finally {
      setRevokingAll(false);
    }
  }

  const strength = getPasswordStrength(newPassword);
  const otherSessionCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Profile & Security</h1>
        <p className="mt-1 text-sm text-slate-400">
          Manage your display name, password, active devices, and recent
          activity.
        </p>
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            toast.type === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
              : "border-red-500/40 bg-red-500/10 text-red-200"
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Account Stats Cards */}
      <section aria-labelledby="stats-heading">
        <h2 id="stats-heading" className="sr-only">
          Account Stats
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs font-medium uppercase text-slate-400">
              Owned Documents
            </div>
            <div className="mt-1.5 text-2xl font-bold text-white">
              {stats.ownedDocuments}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs font-medium uppercase text-slate-400">
              Shared With Me
            </div>
            <div className="mt-1.5 text-2xl font-bold text-white">
              {stats.sharedWithMe}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs font-medium uppercase text-slate-400">
              Active Shares Given
            </div>
            <div className="mt-1.5 text-2xl font-bold text-white">
              {stats.activeSharesGiven}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs font-medium uppercase text-slate-400">
              Storage Used
            </div>
            <div className="mt-1.5 text-2xl font-bold text-white">
              {formatBytes(stats.totalStorageBytes)}
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Account Card */}
        <section
          aria-labelledby="account-heading"
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-6"
        >
          <h2
            id="account-heading"
            className="text-lg font-semibold text-white"
          >
            Account
          </h2>
          <div className="mt-4 space-y-2 text-sm text-slate-300">
            <div>
              <span className="text-xs uppercase text-slate-400">Email: </span>
              <span className="font-medium text-white">{email}</span>
            </div>
            <div>
              <span className="text-xs uppercase text-slate-400">Role: </span>
              <span className="font-medium text-white">{role}</span>
            </div>
            <div>
              <span className="text-xs uppercase text-slate-400">
                Last login:{" "}
              </span>
              <span className="text-slate-200">
                {lastLoginAt
                  ? hydrated
                    ? new Date(lastLoginAt).toLocaleString()
                    : lastLoginAt
                  : "First login"}
              </span>
            </div>
          </div>

          <form
            onSubmit={handleNameSubmit}
            className="mt-6 space-y-3 border-t border-slate-800 pt-5"
          >
            <div>
              <label
                htmlFor="profile-name"
                className="block text-xs font-medium text-slate-300"
              >
                Display name
              </label>
              <input
                id="profile-name"
                name="name"
                type="text"
                required
                maxLength={80}
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  if (nameError) {
                    setNameError(validateNameClient(e.target.value));
                  }
                }}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
              />
              {nameError && (
                <p className="mt-1 text-xs text-red-300">{nameError}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSavingName}
              className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
            >
              {isSavingName ? "Saving..." : "Save name"}
            </button>
          </form>
        </section>

        {/* Security Card: Password Change */}
        <section
          aria-labelledby="security-heading"
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-6"
        >
          <h2
            id="security-heading"
            className="text-lg font-semibold text-white"
          >
            Security & Password
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Changing your password verifies your current password and signs out
            all other devices.
          </p>

          <form onSubmit={handlePasswordSubmit} className="mt-4 space-y-3">
            <PasswordInput
              id="currentPassword"
              name="currentPassword"
              label="Current password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(val) => {
                setCurrentPassword(val);
                if (pwError) setPwError(null);
              }}
            />

            <div>
              <PasswordInput
                id="newPassword"
                name="newPassword"
                label="New password"
                autoComplete="new-password"
                value={newPassword}
                minLength={10}
                maxLength={128}
                onChange={(val) => {
                  setNewPassword(val);
                  if (pwError) setPwError(null);
                }}
              />
              <p className={`mt-1 text-xs ${strength.tone}`}>{strength.label}</p>
            </div>

            <PasswordInput
              id="confirmPassword"
              name="confirmPassword"
              label="Confirm new password"
              autoComplete="new-password"
              value={confirmPassword}
              minLength={10}
              maxLength={128}
              onChange={(val) => {
                setConfirmPassword(val);
                if (pwError) setPwError(null);
              }}
            />

            {pwError && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {pwError}
              </p>
            )}

            <button
              type="submit"
              disabled={isChangingPw}
              className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
            >
              {isChangingPw ? "Updating password..." : "Change password"}
            </button>
          </form>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Active Sessions Card */}
        <section
          aria-labelledby="sessions-heading"
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="sessions-heading"
                className="text-lg font-semibold text-white"
              >
                Active Sessions
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Devices signed into your TrustVault account.
              </p>
            </div>
            {otherSessionCount > 0 && (
              <button
                type="button"
                disabled={revokingAll}
                onClick={handleRevokeOthers}
                className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/20 disabled:opacity-50"
              >
                {revokingAll ? "Signing out..." : "Sign out all other devices"}
              </button>
            )}
          </div>

          {sessionsError ? (
            <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {sessionsError}
            </p>
          ) : sessions.length === 0 ? (
            <p className="mt-4 text-xs text-slate-400">
              No active sessions found.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {sessions.map((s) => (
                <li
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5"
                >
                  <div>
                    <div className="flex items-center gap-2 text-sm font-medium text-white">
                      <span>{s.device}</span>
                      {s.isCurrent && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                          This device
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      Last active:{" "}
                      {hydrated
                        ? formatRelativeTime(s.updatedAt, nowMs)
                        : s.updatedAt}{" "}
                      • Created:{" "}
                      {hydrated
                        ? new Date(s.createdAt).toLocaleDateString()
                        : s.createdAt.slice(0, 10)}
                    </div>
                  </div>

                  {!s.isCurrent && (
                    <button
                      type="button"
                      disabled={sessionBusyId === s.id || revokingAll}
                      onClick={() => handleRevokeOne(s.id)}
                      className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                    >
                      {sessionBusyId === s.id ? "Signing out..." : "Sign out"}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* My Recent Activity Card */}
        <section
          aria-labelledby="activity-heading"
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-6"
        >
          <h2
            id="activity-heading"
            className="text-lg font-semibold text-white"
          >
            My Recent Activity
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Your latest security and document actions.
          </p>

          {activity.length === 0 ? (
            <p className="mt-6 text-sm text-slate-400">No activity yet</p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {activity.map((item, idx) => (
                <li
                  key={`${item.action}-${item.createdAt}-${idx}`}
                  className="flex items-start gap-3 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5"
                >
                  <ActivityIcon action={item.action} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium text-white">
                        {formatActionLabel(item.action)}
                      </span>
                      <time
                        dateTime={item.createdAt}
                        title={
                          hydrated
                            ? new Date(item.createdAt).toLocaleString()
                            : item.createdAt
                        }
                        className="text-xs text-slate-400"
                      >
                        {hydrated
                          ? formatRelativeTime(item.createdAt, nowMs)
                          : item.createdAt.slice(0, 10)}
                      </time>
                    </div>
                    {item.documentTitle && (
                      <div className="truncate text-xs text-sky-300">
                        {item.documentTitle}
                      </div>
                    )}
                    <div className="text-xs text-slate-400">{item.summary}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
