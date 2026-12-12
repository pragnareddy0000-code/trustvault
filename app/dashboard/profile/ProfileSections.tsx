"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Files,
  HardDrive,
  Laptop,
  LogOut,
  Pencil,
  Share2,
  Smartphone,
  Trash2,
  UsersRound,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { UserAvatar } from "@/components/ui/UserAvatar";
import {
  removeUserAvatar,
  seedUserAvatar,
  useUserAvatar,
  validateAndSaveUserAvatar,
} from "@/lib/profile/avatar-storage";
import type {
  AccountStats,
  SafeSessionItem,
} from "@/lib/profile/service";
import {
  formatBytes,
  formatDateShort,
  formatDateTime,
  formatRelativeTime,
} from "@/lib/utils/format";

function getPasswordStrength(password: string): {
  label: string;
  tone: string;
} {
  if (!password) {
    return {
      label: "Advisory strength: Enter a new password to inspect strength.",
      tone: "text-[#667085]",
    };
  }

  let variety = 0;
  if (/[a-z]/.test(password)) variety += 1;
  if (/[A-Z]/.test(password)) variety += 1;
  if (/[0-9]/.test(password)) variety += 1;
  if (/[^A-Za-z0-9]/.test(password)) variety += 1;

  if (password.length >= 14 && variety >= 3) {
    return {
      label: "Advisory strength: Strong",
      tone: "text-[#15803D]",
    };
  }
  if (password.length >= 10 && variety >= 2) {
    return {
      label:
        "Advisory strength: Fair (adding symbols or extra length increases strength)",
      tone: "text-[#D97706]",
    };
  }
  return {
    label:
      "Advisory strength: Weak (mix uppercase, lowercase, numbers, and symbols)",
    tone: "text-[#DC2626]",
  };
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
        className="block text-[13px] font-medium text-[#111111]"
      >
        {label}
      </label>
      <div className="relative mt-1.5">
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
          className="tv-input pr-11"
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#667085] transition hover:bg-[#F5F5F5] hover:text-[#111111]"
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

export function ProfileStatsGrid({ stats }: { stats: AccountStats }) {
  return (
    <section aria-labelledby="stats-heading">
      <h2 id="stats-heading" className="sr-only">
        Account Stats
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Owned Documents"
          value={stats.ownedDocuments}
          icon={Files}
        />
        <StatCard
          label="Shared With Me"
          value={stats.sharedWithMe}
          icon={UsersRound}
        />
        <StatCard
          label="Active Shares Given"
          value={stats.activeSharesGiven}
          icon={Share2}
        />
        <StatCard
          label="Storage Used"
          value={formatBytes(stats.totalStorageBytes)}
          icon={HardDrive}
        />
      </div>
    </section>
  );
}

export function ProfileAccountSection({
  userId,
  initialAvatarUrl = null,
  savedName,
  email,
  role,
  accountCreatedAt,
  lastLoginAt,
  hydrated,
  nameInput,
  nameError,
  isSavingName,
  onNameChange,
  onCancelName,
  onSubmitName,
  onToast,
}: {
  userId: string;
  initialAvatarUrl?: string | null;
  savedName: string;
  email: string;
  role: "user" | "admin";
  accountCreatedAt: string | null;
  lastLoginAt: string | null;
  hydrated: boolean;
  nameInput: string;
  nameError: string | null;
  isSavingName: boolean;
  onNameChange: (next: string) => void;
  onCancelName: () => void;
  onSubmitName: (e: FormEvent<HTMLFormElement>) => Promise<boolean>;
  onToast: (type: "success" | "error", message: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarSrc = useUserAvatar(userId, initialAvatarUrl);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  useEffect(() => {
    seedUserAvatar(userId, initialAvatarUrl);
  }, [initialAvatarUrl, userId]);

  const hasNameChanges = nameInput.trim() !== savedName.trim();

  async function handlePhotoSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setPhotoError(null);
    setSavingPhoto(true);
    try {
      await validateAndSaveUserAvatar(userId, file);
      onToast("success", "Profile photo updated.");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not update profile photo.";
      setPhotoError(msg);
      onToast("error", msg);
    } finally {
      setSavingPhoto(false);
    }
  }

  async function handleRemovePhoto() {
    setPhotoError(null);
    setSavingPhoto(true);
    try {
      await removeUserAvatar(userId);
      onToast("success", "Profile photo removed.");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not remove profile photo.";
      setPhotoError(msg);
      onToast("error", msg);
    } finally {
      setSavingPhoto(false);
    }
  }

  async function handleFormSubmit(e: FormEvent<HTMLFormElement>) {
    const ok = await onSubmitName(e);
    if (ok) {
      setIsEditingProfile(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Profile Header */}
      <section
        aria-label="Account summary"
        className="tv-card flex flex-col justify-between gap-6 p-6 sm:flex-row sm:items-center"
      >
        <div className="flex items-center gap-4">
          <UserAvatar
            userId={userId}
            initialSrc={initialAvatarUrl}
            name={savedName || nameInput}
            email={email}
            size="xl"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-[20px] font-semibold text-[#111111]">
                {savedName.trim() || email}
              </h2>
              <StatusBadge
                label={role === "admin" ? "Administrator" : "Member"}
                tone={role === "admin" ? "accent" : "neutral"}
                showDot={false}
              />
            </div>
            <p className="mt-0.5 truncate text-[13px] text-[#667085]">{email}</p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[#98A2B3]">
              {accountCreatedAt && (
                <span className="tabular-nums">
                  Account created{" "}
                  {hydrated
                    ? formatDateShort(accountCreatedAt)
                    : accountCreatedAt.slice(0, 10)}
                </span>
              )}
              <span className="tabular-nums">
                Last login:{" "}
                {lastLoginAt
                  ? hydrated
                    ? formatDateTime(lastLoginAt)
                    : lastLoginAt.slice(0, 10)
                  : "Current session"}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Profile Photo */}
      <section aria-labelledby="photo-heading" className="tv-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3
              id="photo-heading"
              className="text-[16px] font-semibold text-[#111111]"
            >
              Profile photo
            </h3>
            <p className="mt-1 text-[13px] text-[#667085]">
              Upload a JPG, PNG, or WebP image up to 5 MB.{" "}
              <span className="font-medium text-[#2B2644]">
                Saved to your account
              </span>{" "}
              and visible in any browser where you sign in.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-0.5 text-[11px] font-medium text-[#667085]">
            Synced across browsers
          </span>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-4">
          <UserAvatar
            userId={userId}
            initialSrc={initialAvatarUrl}
            name={savedName || nameInput}
            email={email}
            size="xl"
          />

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handlePhotoSelected}
            aria-label="Choose profile photo"
            className="sr-only"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={savingPhoto}
              onClick={() => fileInputRef.current?.click()}
              className="tv-btn-secondary"
            >
              <Camera size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>
                {savingPhoto
                  ? "Processing..."
                  : avatarSrc
                    ? "Replace photo"
                    : "Upload photo"}
              </span>
            </button>

            {avatarSrc && (
              <button
                type="button"
                disabled={savingPhoto}
                onClick={handleRemovePhoto}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#FECACA] bg-white px-3.5 text-[13px] font-medium text-[#DC2626] transition hover:bg-[#FEF2F2]"
              >
                <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>Remove photo</span>
              </button>
            )}
          </div>
        </div>

        {photoError && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]"
          >
            {photoError}
          </p>
        )}
      </section>

      {/* Personal Information */}
      <section aria-labelledby="personal-info-heading" className="tv-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
          <div>
            <h3
              id="personal-info-heading"
              className="text-[16px] font-semibold text-[#111111]"
            >
              Personal Information
            </h3>
            <p className="mt-0.5 text-[13px] text-[#667085]">
              Update your display name. Email and role are managed by your
              account record.
            </p>
          </div>

          {!isEditingProfile && (
            <button
              type="button"
              onClick={() => setIsEditingProfile(true)}
              className="tv-btn-secondary"
            >
              <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Edit Profile</span>
            </button>
          )}
        </div>

        <form onSubmit={handleFormSubmit} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-name"
                className="block text-[13px] font-medium text-[#111111]"
              >
                Full Name
              </label>
              <input
                id="profile-name"
                name="name"
                type="text"
                required
                maxLength={80}
                disabled={!isEditingProfile || isSavingName}
                value={nameInput}
                onChange={(e) => onNameChange(e.target.value)}
                className="tv-input mt-1.5 disabled:cursor-default disabled:bg-[#F9FAFB] disabled:text-[#111111]"
              />
              {nameError && (
                <p role="alert" className="mt-1.5 text-[12px] text-[#DC2626]">
                  {nameError}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-email"
                className="block text-[13px] font-medium text-[#111111]"
              >
                Email Address
              </label>
              <input
                id="profile-email"
                type="email"
                readOnly
                disabled
                value={email}
                className="tv-input mt-1.5 cursor-not-allowed bg-[#F9FAFB] text-[#667085]"
              />
              <p className="mt-1 text-[11px] text-[#98A2B3]">
                Verified account email (read-only)
              </p>
            </div>
          </div>

          {isEditingProfile && (
            <div className="flex flex-wrap items-center gap-2.5 border-t border-[#E5E7EB] pt-4">
              <button
                type="submit"
                disabled={isSavingName || !hasNameChanges || Boolean(nameError)}
                className="tv-btn-primary"
              >
                <Check size={14} strokeWidth={2} aria-hidden="true" />
                <span>{isSavingName ? "Saving..." : "Save Changes"}</span>
              </button>
              <button
                type="button"
                disabled={isSavingName}
                onClick={() => {
                  onCancelName();
                  setIsEditingProfile(false);
                }}
                className="tv-btn-secondary"
              >
                <X size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>Cancel</span>
              </button>
            </div>
          )}
        </form>
      </section>
    </div>
  );
}

export function ProfilePasswordSection({
  currentPassword,
  newPassword,
  confirmPassword,
  pwError,
  isChangingPw,
  onCurrentPasswordChange,
  onNewPasswordChange,
  onConfirmPasswordChange,
  onSubmit,
}: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  pwError: string | null;
  isChangingPw: boolean;
  onCurrentPasswordChange: (val: string) => void;
  onNewPasswordChange: (val: string) => void;
  onConfirmPasswordChange: (val: string) => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}) {
  const strength = getPasswordStrength(newPassword);
  const meetsLength = newPassword.length >= 10 && newPassword.length <= 128;
  const differsFromCurrent =
    newPassword.length > 0 && newPassword !== currentPassword;
  const hasConfirm = confirmPassword.length > 0;
  const passwordsMatch = hasConfirm && confirmPassword === newPassword;

  return (
    <section aria-labelledby="security-heading" className="tv-card max-w-2xl p-6">
      <h2
        id="security-heading"
        className="text-[18px] font-semibold text-[#111111]"
      >
        Change Password
      </h2>
      <p className="mt-1 text-[13px] text-[#667085]">
        Changing your password verifies your current password and signs out all
        other devices.
      </p>

      <form onSubmit={onSubmit} className="mt-5 space-y-4">
        <PasswordInput
          id="currentPassword"
          name="currentPassword"
          label="Current Password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={onCurrentPasswordChange}
        />

        <div>
          <PasswordInput
            id="newPassword"
            name="newPassword"
            label="New Password"
            autoComplete="new-password"
            value={newPassword}
            minLength={10}
            maxLength={128}
            onChange={onNewPasswordChange}
          />
          <div className="mt-2 space-y-1 text-[12px]">
            <p className={strength.tone}>{strength.label}</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[#667085]">
              <span
                className={
                  newPassword.length > 0
                    ? meetsLength
                      ? "text-[#15803D]"
                      : "text-[#DC2626]"
                    : ""
                }
              >
                Policy: 10–128 characters
              </span>
              <span
                className={
                  newPassword.length > 0 && currentPassword.length > 0
                    ? differsFromCurrent
                      ? "text-[#15803D]"
                      : "text-[#DC2626]"
                    : ""
                }
              >
                Must differ from current password
              </span>
            </div>
          </div>
        </div>

        <div>
          <PasswordInput
            id="confirmPassword"
            name="confirmPassword"
            label="Confirm New Password"
            autoComplete="new-password"
            value={confirmPassword}
            minLength={10}
            maxLength={128}
            onChange={onConfirmPasswordChange}
          />
          {hasConfirm && (
            <p
              className={`mt-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium ${
                passwordsMatch ? "text-[#15803D]" : "text-[#DC2626]"
              }`}
            >
              {passwordsMatch && (
                <CheckCircle2 size={13} strokeWidth={2} aria-hidden="true" />
              )}
              <span>
                {passwordsMatch
                  ? "Passwords match"
                  : "Passwords do not match"}
              </span>
            </p>
          )}
        </div>

        {pwError && (
          <p
            role="alert"
            className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]"
          >
            {pwError}
          </p>
        )}

        <div className="pt-1">
          <button
            type="submit"
            disabled={isChangingPw}
            className="tv-btn-primary"
          >
            {isChangingPw ? "Updating password..." : "Update Password"}
          </button>
        </div>
      </form>
    </section>
  );
}

export function ProfileSessionsSection({
  sessions,
  sessionsError,
  hydrated,
  nowMs,
  sessionBusyId,
  revokingAll,
  onRevokeOne,
  onRevokeOthers,
}: {
  sessions: SafeSessionItem[];
  sessionsError: string | null;
  hydrated: boolean;
  nowMs: number;
  sessionBusyId: string | null;
  revokingAll: boolean;
  onRevokeOne: (sessionId: string) => Promise<void>;
  onRevokeOthers: () => Promise<void>;
}) {
  const [confirmOneId, setConfirmOneId] = useState<string | null>(null);
  const [confirmAllOpen, setConfirmAllOpen] = useState(false);

  const otherSessionCount = sessions.filter((s) => !s.isCurrent).length;
  const confirmTarget = sessions.find((s) => s.id === confirmOneId) ?? null;

  return (
    <section aria-labelledby="sessions-heading" className="tv-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
        <div>
          <h2
            id="sessions-heading"
            className="text-[18px] font-semibold text-[#111111]"
          >
            Active Sessions
          </h2>
          <p className="mt-1 text-[13px] text-[#667085]">
            Review devices currently signed in to your account.
          </p>
        </div>
        {otherSessionCount > 0 && (
          <button
            type="button"
            disabled={revokingAll}
            onClick={() => setConfirmAllOpen(true)}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#FECACA] bg-white px-3.5 text-[13px] font-medium text-[#DC2626] transition hover:bg-[#FEF2F2] disabled:opacity-50"
          >
            <LogOut size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>
              {revokingAll
                ? "Signing out..."
                : "Sign out of other sessions"}
            </span>
          </button>
        )}
      </div>

      {sessionsError ? (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]"
        >
          {sessionsError}
        </p>
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={Laptop}
          title="No active sessions found"
          description="Session information is currently unavailable."
          className="mt-4 border-dashed"
        />
      ) : (
        <ul className="mt-5 space-y-3">
          {sessions.map((s) => {
            const isMobile = /iOS|Android/i.test(s.device);
            const DeviceIcon = isMobile ? Smartphone : Laptop;
            return (
              <li
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3.5"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#2B2644]">
                    <DeviceIcon size={17} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold text-[#111111]">
                        {s.device}
                      </span>
                      {s.isCurrent ? (
                        <StatusBadge label="Current Session" tone="success" />
                      ) : (
                        <StatusBadge label="Active" tone="neutral" />
                      )}
                    </div>
                    <div className="tabular-nums mt-1 text-[12px] text-[#667085]">
                      Last active:{" "}
                      {hydrated
                        ? formatRelativeTime(s.updatedAt, nowMs)
                        : s.updatedAt}{" "}
                      · Signed in:{" "}
                      {hydrated
                        ? formatDateShort(s.createdAt)
                        : s.createdAt.slice(0, 10)}
                    </div>
                  </div>
                </div>

                {!s.isCurrent && (
                  <button
                    type="button"
                    disabled={sessionBusyId === s.id || revokingAll}
                    onClick={() => setConfirmOneId(s.id)}
                    className="tv-btn-secondary min-h-[36px] px-3 py-1 text-[12px]"
                  >
                    <LogOut size={13} strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {sessionBusyId === s.id
                        ? "Revoking..."
                        : "Revoke Session"}
                    </span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title="Revoke this session?"
        itemName={confirmTarget?.device}
        description="This device will be signed out immediately and must re-authenticate to access TrustVault."
        confirmLabel="Revoke Session"
        destructive
        loading={Boolean(confirmTarget && sessionBusyId === confirmTarget.id)}
        onConfirm={async () => {
          if (!confirmTarget) return;
          await onRevokeOne(confirmTarget.id);
          setConfirmOneId(null);
        }}
        onCancel={() => setConfirmOneId(null)}
      />

      <ConfirmDialog
        open={confirmAllOpen}
        title="Sign out of all other sessions?"
        description={`This will immediately sign out ${otherSessionCount} other active ${
          otherSessionCount === 1 ? "session" : "sessions"
        }. Your current session will remain signed in.`}
        confirmLabel="Sign out other sessions"
        destructive
        loading={revokingAll}
        onConfirm={async () => {
          await onRevokeOthers();
          setConfirmAllOpen(false);
        }}
        onCancel={() => setConfirmAllOpen(false)}
      />
    </section>
  );
}
