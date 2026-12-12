"use client";

import type { FormEvent } from "react";
import { Share2 } from "lucide-react";
import {
  SelectDropdown,
  type SelectDropdownOption,
} from "@/components/ui/SelectDropdown";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type {
  ExpiryPreset,
  ShareItem,
  SharePermission,
  ShareStatus,
} from "./SharePanel";
import { formatRemainingTime } from "./shareExpiryFormat";

const SHARE_PERMISSION_OPTIONS: Array<SelectDropdownOption<SharePermission>> = [
  { value: "view", label: "View only" },
  { value: "view_once", label: "View once" },
  { value: "download", label: "View + Download" },
];

const ROW_PERMISSION_OPTIONS: Array<SelectDropdownOption<SharePermission>> = [
  { value: "view", label: "View only" },
  { value: "view_once", label: "View once" },
  { value: "download", label: "Download" },
];

const EXPIRY_PRESET_OPTIONS: Array<SelectDropdownOption<ExpiryPreset>> = [
  { value: "never", label: "Expires: Never" },
  { value: "1h", label: "Expires: 1 hour" },
  { value: "1d", label: "Expires: 1 day" },
  { value: "7d", label: "Expires: 7 days" },
  { value: "30d", label: "Expires: 30 days" },
  { value: "custom", label: "Expires: Custom date & time" },
];

const EDIT_EXPIRY_PRESET_OPTIONS: Array<SelectDropdownOption<ExpiryPreset>> = [
  { value: "never", label: "Never (remove expiry)" },
  { value: "1h", label: "1 hour from now" },
  { value: "1d", label: "1 day from now" },
  { value: "7d", label: "7 days from now" },
  { value: "30d", label: "30 days from now" },
  { value: "custom", label: "Custom date & time" },
];

export function ShareStatusBadge({ status }: { status: ShareStatus }) {
  if (status === "active") {
    return <StatusBadge label="Active" tone="success" />;
  }
  if (status === "expired") {
    return <StatusBadge label="Expired" tone="warning" />;
  }
  return <StatusBadge label="Revoked" tone="error" />;
}

export function ShareGrantForm({
  email,
  permission,
  expiresPreset,
  customExpiry,
  minDateTimeLocal,
  busy,
  onEmailChange,
  onPermissionChange,
  onPresetChange,
  onCustomExpiryChange,
  onSubmit,
}: {
  email: string;
  permission: SharePermission;
  expiresPreset: ExpiryPreset;
  customExpiry: string;
  minDateTimeLocal: string;
  busy: boolean;
  onEmailChange: (next: string) => void;
  onPermissionChange: (next: SharePermission) => void;
  onPresetChange: (next: ExpiryPreset) => void;
  onCustomExpiryChange: (next: string) => void;
  onSubmit: (e: FormEvent) => void;
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="mt-4 flex flex-wrap items-center gap-2.5"
    >
      <input
        type="email"
        required
        aria-label="Recipient email"
        value={email}
        onChange={(e) => onEmailChange(e.target.value)}
        placeholder="colleague@example.com"
        className="tv-input min-w-[200px] flex-1"
      />
      <SelectDropdown
        ariaLabel="Share permission"
        value={permission}
        options={SHARE_PERMISSION_OPTIONS}
        onChange={onPermissionChange}
        className="min-h-[40px] shrink-0"
      />

      <SelectDropdown
        ariaLabel="Expires"
        value={expiresPreset}
        options={EXPIRY_PRESET_OPTIONS}
        onChange={onPresetChange}
        className="min-h-[40px] shrink-0"
      />

      {expiresPreset === "custom" && (
        <input
          type="datetime-local"
          required
          aria-label="Custom expiry date and time"
          min={minDateTimeLocal}
          value={customExpiry}
          onChange={(e) => onCustomExpiryChange(e.target.value)}
          className="tv-input w-auto"
        />
      )}

      <button type="submit" disabled={busy} className="tv-btn-primary shrink-0">
        <Share2 size={14} strokeWidth={1.75} aria-hidden="true" />
        <span>Share</span>
      </button>
    </form>
  );
}

export function ShareListRow({
  item,
  status,
  nowMs,
  busy,
  isEditing,
  editPreset,
  editCustomExpiry,
  minDateTimeLocal,
  onChangePermission,
  onToggleEditor,
  onRevoke,
  onEditPresetChange,
  onEditCustomExpiryChange,
  onSaveExpiry,
  onCancelEdit,
}: {
  item: ShareItem;
  status: ShareStatus;
  nowMs: number;
  busy: boolean;
  isEditing: boolean;
  editPreset: ExpiryPreset;
  editCustomExpiry: string;
  minDateTimeLocal: string;
  onChangePermission: (shareId: string, next: SharePermission) => void;
  onToggleEditor: (item: ShareItem, status: ShareStatus) => void;
  onRevoke: (shareId: string) => void;
  onEditPresetChange: (next: ExpiryPreset) => void;
  onEditCustomExpiryChange: (next: string) => void;
  onSaveExpiry: (shareId: string) => void;
  onCancelEdit: () => void;
}) {
  return (
    <div className="space-y-2.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-[13px] font-semibold text-[#111111]">
              {item.granteeEmail}
            </span>
            <ShareStatusBadge status={status} />
          </div>

          <div className="tabular-nums mt-0.5 text-[12px] text-[#667085]">
            Granted {new Date(item.createdAt).toLocaleString()}
            {status === "active" && item.expiresAt && (
              <>
                {" · "}
                <span title={new Date(item.expiresAt).toLocaleString()}>
                  {formatRemainingTime(item.expiresAt, nowMs)}
                </span>
              </>
            )}
            {status === "active" && !item.expiresAt && " · No expiry"}
            {status === "expired" && item.expiresAt && (
              <>
                {" · Expired "}
                {new Date(item.expiresAt).toLocaleString()}
              </>
            )}
          </div>
        </div>

        {status !== "revoked" && (
          <div className="flex flex-wrap items-center gap-2">
            <SelectDropdown
              ariaLabel={`Permission for ${item.granteeEmail}`}
              value={item.permission}
              disabled={busy}
              options={ROW_PERMISSION_OPTIONS}
              onChange={(next) => onChangePermission(item.id, next)}
              align="end"
              className="min-h-[34px] py-1 text-[12px]"
            />

            <button
              type="button"
              disabled={busy}
              onClick={() => onToggleEditor(item, status)}
              className="tv-btn-secondary min-h-[34px] px-3 py-1 text-[12px]"
            >
              {status === "expired" ? "Extend" : "Change expiry"}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => onRevoke(item.id)}
              className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-[#FECACA] bg-white px-3 py-1 text-[12px] font-medium text-[#DC2626] transition hover:bg-[#FEF2F2] disabled:opacity-50"
            >
              Revoke
            </button>
          </div>
        )}
      </div>

      {isEditing && status !== "revoked" && (
        <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] pt-2.5">
          <SelectDropdown
            ariaLabel={`Updated expiry for ${item.granteeEmail}`}
            value={editPreset}
            options={EDIT_EXPIRY_PRESET_OPTIONS}
            onChange={onEditPresetChange}
            className="min-h-[34px] py-1 text-[12px]"
          />

          {editPreset === "custom" && (
            <input
              type="datetime-local"
              aria-label={`Custom expiry for ${item.granteeEmail}`}
              min={minDateTimeLocal}
              value={editCustomExpiry}
              onChange={(e) => onEditCustomExpiryChange(e.target.value)}
              className="tv-input min-h-[34px] w-auto py-1 text-[12px]"
            />
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => onSaveExpiry(item.id)}
            className="tv-btn-primary min-h-[34px] px-3 py-1 text-[12px]"
          >
            Save
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onCancelEdit}
            className="tv-btn-secondary min-h-[34px] px-3 py-1 text-[12px]"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
