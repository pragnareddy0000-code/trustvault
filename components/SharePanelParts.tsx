"use client";

import type { FormEvent } from "react";
import { Share2 } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type {
  ExpiryPreset,
  ShareItem,
  SharePermission,
  ShareStatus,
} from "./SharePanel";
import { formatRemainingTime } from "./shareExpiryFormat";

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
    <form onSubmit={onSubmit} className="mt-4 flex flex-wrap gap-2.5">
      <input
        type="email"
        required
        aria-label="Recipient email"
        value={email}
        onChange={(e) => onEmailChange(e.target.value)}
        placeholder="colleague@example.com"
        className="tv-input min-w-[200px] flex-1"
      />
      <select
        aria-label="Share permission"
        value={permission}
        onChange={(e) => onPermissionChange(e.target.value as SharePermission)}
        className="tv-input w-auto"
      >
        <option value="view">View only</option>
        <option value="view_once">View once</option>
        <option value="download">View + Download</option>
      </select>

      <select
        aria-label="Expires"
        value={expiresPreset}
        onChange={(e) => onPresetChange(e.target.value as ExpiryPreset)}
        className="tv-input w-auto"
      >
        <option value="never">Expires: Never</option>
        <option value="1h">Expires: 1 hour</option>
        <option value="1d">Expires: 1 day</option>
        <option value="7d">Expires: 7 days</option>
        <option value="30d">Expires: 30 days</option>
        <option value="custom">Expires: Custom date &amp; time</option>
      </select>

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

      <button type="submit" disabled={busy} className="tv-btn-primary">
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
            <select
              aria-label={`Permission for ${item.granteeEmail}`}
              value={item.permission}
              disabled={busy}
              onChange={(e) =>
                onChangePermission(item.id, e.target.value as SharePermission)
              }
              className="tv-input min-h-[34px] w-auto py-1 text-[12px]"
            >
              <option value="view">View only</option>
              <option value="view_once">View once</option>
              <option value="download">Download</option>
            </select>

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
          <select
            aria-label={`Updated expiry for ${item.granteeEmail}`}
            value={editPreset}
            onChange={(e) => onEditPresetChange(e.target.value as ExpiryPreset)}
            className="tv-input min-h-[34px] w-auto py-1 text-[12px]"
          >
            <option value="never">Never (remove expiry)</option>
            <option value="1h">1 hour from now</option>
            <option value="1d">1 day from now</option>
            <option value="7d">7 days from now</option>
            <option value="30d">30 days from now</option>
            <option value="custom">Custom date &amp; time</option>
          </select>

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
