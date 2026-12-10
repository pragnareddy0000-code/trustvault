"use client";

import {
  useCallback,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import {
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  Share2,
  ShieldAlert,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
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
      tone: "text-[var(--text-secondary)]",
    };
  }
  if (password.length < 10) {
    return {
      label: `Too short (${password.length}/10 minimum characters).`,
      tone: "text-[var(--accent-red)]",
    };
  }

  let variety = 0;
  if (/[a-z]/.test(password)) variety += 1;
  if (/[A-Z]/.test(password)) variety += 1;
  if (/[0-9]/.test(password)) variety += 1;
  if (/[^A-Za-z0-9]/.test(password)) variety += 1;

  if (password.length >= 14 && variety >= 3) {
    return { label: "Strength: Strong", tone: "text-[var(--accent-teal)]" };
  }
  if (variety >= 2) {
    return {
      label: "Strength: Fair (add symbols or extra length to strengthen)",
      tone: "text-[var(--accent-amber)]",
    };
  }
  return {
    label: "Strength: Weak (mix uppercase, numbers, and symbols)",
    tone: "text-[var(--accent-amber)]",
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
  const Icon =
    action === "upload"
      ? Upload
      : action === "download"
        ? Download
        : action === "view"
          ? Eye
          : action === "share"
            ? Share2
            : action === "revoke"
              ? XCircle
              : action === "delete"
                ? Trash2
                : action === "password_changed" ||
                    action === "sessions_revoked"
                  ? KeyRound
                  : action === "access_denied" || action === "login_failed"
                    ? ShieldAlert
                    : LogIn;

  return (
    <span
      aria-hidden="true"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--accent-teal)]"
    >
      <Icon size={15} strokeWidth={1.75} />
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
      <label
        htmlFor={id}
        className="block text-xs font-medium text-[var(--text-secondary)]"
      >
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
          className="dash-input pr-11"
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
        >
          {visible ? (
            <EyeOff size={15} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Eye size={15} strokeWidth={1.75} aria-hidden="true" />
          )}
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

  const [nameInput, setNameInput] = useState(initialName);
  const [nameError, setNameError] = useState<string | null>(null);
  const [isSavingName, setIsSavingName] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [isChangingPw, setIsChangingPw] = useState(false);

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
        <h1 className="text-[28px] font-bold tracking-tight text-[var(--accent-teal)]">
          Profile &amp; Security
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Manage your display name, password, active devices, and recent
          activity.
        </p>
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`dash-panel flex items-center justify-between gap-3 px-4 py-3 text-sm ${
            toast.type === "success"
              ? "border-[var(--accent-teal)]/45 bg-[var(--accent-teal-dim)] text-[var(--accent-teal)]"
              : "border-[var(--accent-red)]/45 bg-[var(--accent-red)]/10 text-[var(--accent-red)]"
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <section aria-labelledby="stats-heading">
        <h2 id="stats-heading" className="sr-only">
          Account Stats
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="dash-panel p-4">
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              Owned documents
            </div>
            <div className="tabular-nums mt-1.5 text-2xl font-bold text-[var(--text-primary)]">
              {stats.ownedDocuments}
            </div>
          </div>
          <div className="dash-panel p-4">
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              Shared with me
            </div>
            <div className="tabular-nums mt-1.5 text-2xl font-bold text-[var(--text-primary)]">
              {stats.sharedWithMe}
            </div>
          </div>
          <div className="dash-panel p-4">
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              Active shares given
            </div>
            <div className="tabular-nums mt-1.5 text-2xl font-bold text-[var(--text-primary)]">
              {stats.activeSharesGiven}
            </div>
          </div>
          <div className="dash-panel p-4">
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              Storage used
            </div>
            <div className="tabular-nums mt-1.5 text-2xl font-bold text-[var(--text-primary)]">
              {formatBytes(stats.totalStorageBytes)}
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="account-heading" className="dash-panel p-6">
          <h2
            id="account-heading"
            className="text-lg font-semibold text-[var(--text-primary)]"
          >
            Account
          </h2>
          <div className="mt-4 space-y-2 text-sm text-[var(--text-secondary)]">
            <div>
              <span className="text-xs text-[var(--text-muted)]">Email: </span>
              <span className="font-medium text-[var(--text-primary)]">
                {email}
              </span>
            </div>
            <div>
              <span className="text-xs text-[var(--text-muted)]">
                Role (read-only):{" "}
              </span>
              <span className="font-medium text-[var(--text-primary)]">
                {role}
              </span>
            </div>
            <div>
              <span className="text-xs text-[var(--text-muted)]">
                Last login:{" "}
              </span>
              <span className="tabular-nums text-[var(--text-primary)]">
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
            className="mt-6 space-y-3 border-t border-[var(--border-subtle)] pt-5"
          >
            <div>
              <label
                htmlFor="profile-name"
                className="block text-xs font-medium text-[var(--text-secondary)]"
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
                className="dash-input mt-1"
              />
              {nameError && (
                <p className="mt-1 text-xs text-[var(--accent-red)]">
                  {nameError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSavingName}
              className="dash-pill-teal text-xs"
            >
              {isSavingName ? "Saving..." : "Save name"}
            </button>
          </form>
        </section>

        <section aria-labelledby="security-heading" className="dash-panel p-6">
          <h2
            id="security-heading"
            className="text-lg font-semibold text-[var(--text-primary)]"
          >
            Security &amp; Password
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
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
              <p className="rounded-[10px] border border-[var(--accent-red)]/40 bg-[var(--accent-red)]/10 px-3 py-2 text-xs text-[var(--accent-red)]">
                {pwError}
              </p>
            )}

            <button
              type="submit"
              disabled={isChangingPw}
              className="dash-pill-teal text-xs"
            >
              {isChangingPw ? "Updating password..." : "Change password"}
            </button>
          </form>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="sessions-heading" className="dash-panel p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="sessions-heading"
                className="text-lg font-semibold text-[var(--text-primary)]"
              >
                Active Sessions
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Devices signed into your TrustVault account.
              </p>
            </div>
            {otherSessionCount > 0 && (
              <button
                type="button"
                disabled={revokingAll}
                onClick={handleRevokeOthers}
                className="dash-pill border-[var(--accent-red)]/40 text-xs text-[var(--accent-red)]"
              >
                {revokingAll ? "Signing out..." : "Sign out all other devices"}
              </button>
            )}
          </div>

          {sessionsError ? (
            <p className="mt-4 rounded-[10px] border border-[var(--accent-red)]/40 bg-[var(--accent-red)]/10 px-3 py-2 text-xs text-[var(--accent-red)]">
              {sessionsError}
            </p>
          ) : sessions.length === 0 ? (
            <p className="mt-4 text-xs text-[var(--text-secondary)]">
              No active sessions found.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {sessions.map((s) => (
                <li
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-panel-elevated)]/60 px-3.5 py-2.5"
                >
                  <div>
                    <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                      <span>{s.device}</span>
                      {s.isCurrent && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-teal-dim)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-teal)]">
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 rounded-full bg-[var(--accent-teal)]"
                          />
                          This device
                        </span>
                      )}
                    </div>
                    <div className="tabular-nums mt-0.5 text-xs text-[var(--text-secondary)]">
                      Last active:{" "}
                      {hydrated
                        ? formatRelativeTime(s.updatedAt, nowMs)
                        : s.updatedAt}{" "}
                      · Created:{" "}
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
                      className="dash-pill text-xs"
                    >
                      <LogOut size={13} strokeWidth={1.75} aria-hidden="true" />
                      <span>
                        {sessionBusyId === s.id ? "Signing out..." : "Sign out"}
                      </span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="activity-heading" className="dash-panel p-6">
          <h2
            id="activity-heading"
            className="text-lg font-semibold text-[var(--text-primary)]"
          >
            My Recent Activity
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Your latest security and document actions.
          </p>

          {activity.length === 0 ? (
            <p className="mt-6 text-sm text-[var(--text-secondary)]">
              No activity yet
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {activity.map((item, idx) => (
                <li
                  key={`${item.action}-${item.createdAt}-${idx}`}
                  className="flex items-start gap-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-panel-elevated)]/60 px-3.5 py-2.5"
                >
                  <ActivityIcon action={item.action} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[var(--text-primary)]">
                        {formatActionLabel(item.action)}
                      </span>
                      <time
                        dateTime={item.createdAt}
                        title={
                          hydrated
                            ? new Date(item.createdAt).toLocaleString()
                            : item.createdAt
                        }
                        className="tabular-nums text-xs text-[var(--text-secondary)]"
                      >
                        {hydrated
                          ? formatRelativeTime(item.createdAt, nowMs)
                          : item.createdAt.slice(0, 10)}
                      </time>
                    </div>
                    {item.documentTitle && (
                      <div className="truncate text-xs text-[var(--accent-teal)]">
                        {item.documentTitle}
                      </div>
                    )}
                    <div className="text-xs text-[var(--text-secondary)]">
                      {item.summary}
                    </div>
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
