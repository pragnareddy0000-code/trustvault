"use client";

import {
  useCallback,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { KeyRound, MonitorSmartphone, UserRound } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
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
import {
  ProfileAccountSection,
  ProfilePasswordSection,
  ProfileSessionsSection,
  ProfileStatsGrid,
} from "./ProfileSections";

type ProfileTab = "account" | "password" | "sessions";

interface ProfileClientProps {
  userId: string;
  initialAvatarUrl?: string | null;
  initialName: string;
  email: string;
  role: "user" | "admin";
  accountCreatedAt: string | null;
  lastLoginAt: string | null;
  initialStats: AccountStats;
  initialActivity: SafeActivityItem[];
  initialSessions: SafeSessionItem[];
  sessionsError: string | null;
  initialTab?: ProfileTab;
}

const emptySubscribe = () => () => {};
function useIsHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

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

function validatePasswordClient(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string
): string | null {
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

const TABS: Array<{ id: ProfileTab; label: string; icon: typeof UserRound }> = [
  { id: "account", label: "My Account", icon: UserRound },
  { id: "password", label: "Change Password", icon: KeyRound },
  { id: "sessions", label: "Active Sessions", icon: MonitorSmartphone },
];

export function ProfileClient({
  userId,
  initialAvatarUrl = null,
  initialName,
  email,
  role,
  accountCreatedAt,
  lastLoginAt,
  initialStats,
  initialSessions,
  sessionsError,
  initialTab = "account",
}: ProfileClientProps) {
  const hydrated = useIsHydrated();
  const [activeTab, setActiveTab] = useState<ProfileTab>(initialTab);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [savedName, setSavedName] = useState(initialName);
  const [nameInput, setNameInput] = useState(initialName);
  const [nameError, setNameError] = useState<string | null>(null);
  const [isSavingName, setIsSavingName] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [isChangingPw, setIsChangingPw] = useState(false);

  const [stats, setStats] = useState<AccountStats>(initialStats);
  const [sessions, setSessions] = useState<SafeSessionItem[]>(initialSessions);
  const [sessionBusyId, setSessionBusyId] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);

  const refreshProfileData = useCallback(async () => {
    const [statsRes, sessionsRes] = await Promise.all([
      fetch("/api/me/stats", { cache: "no-store" }),
      fetch("/api/me/sessions", { cache: "no-store" }),
    ]);

    if (statsRes.ok) {
      const data = await statsRes.json();
      if (data.stats) setStats(data.stats);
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

  async function handleNameSubmit(
    e: FormEvent<HTMLFormElement>
  ): Promise<boolean> {
    e.preventDefault();
    const validationErr = validateNameClient(nameInput);
    if (validationErr) {
      setNameError(validationErr);
      return false;
    }

    setNameError(null);
    setIsSavingName(true);
    try {
      const formData = new FormData();
      formData.set("name", nameInput);
      const res = await updateNameAction({ error: null, success: null }, formData);
      if (res.error) {
        setNameError(res.error);
        setToast({ type: "error", message: res.error });
        return false;
      } else if (res.success) {
        const nextName =
          typeof res.name === "string" ? res.name : nameInput.trim();
        setSavedName(nextName);
        setNameInput(nextName);
        setToast({ type: "success", message: res.success });
        return true;
      }
      return false;
    } catch {
      const msg = "Failed to update name.";
      setNameError(msg);
      setToast({ type: "error", message: msg });
      return false;
    } finally {
      setIsSavingName(false);
    }
  }

  async function handlePasswordSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const validationErr = validatePasswordClient(
      currentPassword,
      newPassword,
      confirmPassword
    );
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
          message: res.success || "Session revoked.",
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
          message: res.success || "Other sessions signed out.",
        });
        await refreshProfileData();
      }
    } finally {
      setRevokingAll(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile & Settings"
        subtitle="Manage your personal information, account security and active sessions."
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-[13px] ${
            toast.type === "success"
              ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
              : "border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]"
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-[12px] font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Secondary Vertical Settings Navigation */}
        <nav
          aria-label="Profile settings sections"
          role="tablist"
          className="flex flex-row gap-1.5 overflow-x-auto rounded-2xl border border-[#E5E7EB] bg-white p-2 lg:col-span-3 lg:flex-col lg:self-start"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`profile-tab-${tab.id}`}
                aria-selected={active}
                aria-controls={`profile-panel-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-[13px] transition lg:w-full ${
                  active
                    ? "bg-[#ECEAF2] font-semibold text-[#2B2644]"
                    : "font-medium text-[#667085] hover:bg-[#F5F5F5] hover:text-[#111111]"
                }`}
              >
                <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="lg:col-span-9">
          {activeTab === "account" && (
            <div
              role="tabpanel"
              id="profile-panel-account"
              aria-labelledby="profile-tab-account"
              className="space-y-6"
            >
              <ProfileAccountSection
                userId={userId}
                initialAvatarUrl={initialAvatarUrl}
                savedName={savedName}
                email={email}
                role={role}
                accountCreatedAt={accountCreatedAt}
                lastLoginAt={lastLoginAt}
                hydrated={hydrated}
                nameInput={nameInput}
                nameError={nameError}
                isSavingName={isSavingName}
                onNameChange={(next) => {
                  setNameInput(next);
                  if (nameError) setNameError(validateNameClient(next));
                }}
                onCancelName={() => {
                  setNameInput(savedName);
                  setNameError(null);
                }}
                onSubmitName={handleNameSubmit}
                onToast={(type, message) => setToast({ type, message })}
              />
              <ProfileStatsGrid stats={stats} />
            </div>
          )}

          {activeTab === "password" && (
            <div
              role="tabpanel"
              id="profile-panel-password"
              aria-labelledby="profile-tab-password"
            >
              <ProfilePasswordSection
                currentPassword={currentPassword}
                newPassword={newPassword}
                confirmPassword={confirmPassword}
                pwError={pwError}
                isChangingPw={isChangingPw}
                onCurrentPasswordChange={(val) => {
                  setCurrentPassword(val);
                  if (pwError) setPwError(null);
                }}
                onNewPasswordChange={(val) => {
                  setNewPassword(val);
                  if (pwError) setPwError(null);
                }}
                onConfirmPasswordChange={(val) => {
                  setConfirmPassword(val);
                  if (pwError) setPwError(null);
                }}
                onSubmit={handlePasswordSubmit}
              />
            </div>
          )}

          {activeTab === "sessions" && (
            <div
              role="tabpanel"
              id="profile-panel-sessions"
              aria-labelledby="profile-tab-sessions"
            >
              <ProfileSessionsSection
                sessions={sessions}
                sessionsError={sessionsError}
                hydrated={hydrated}
                nowMs={nowMs}
                sessionBusyId={sessionBusyId}
                revokingAll={revokingAll}
                onRevokeOne={handleRevokeOne}
                onRevokeOthers={handleRevokeOthers}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
