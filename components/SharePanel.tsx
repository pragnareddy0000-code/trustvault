"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  useBroadcastLiveEvent,
  useLiveSync,
} from "@/components/RealtimeProvider";
import { ShareGrantForm, ShareListRow } from "./SharePanelParts";

export type SharePermission = "view" | "view_once" | "download";
export type ShareStatus = "active" | "expired" | "revoked";
export type ExpiryPreset = "never" | "1h" | "1d" | "7d" | "30d" | "custom";

export interface ShareItem {
  id: string;
  granteeId: string;
  granteeEmail: string;
  granteeName: string | null;
  permission: SharePermission;
  createdAt: string;
  expiresAt?: string | null;
  revokedAt: string | null;
  status?: ShareStatus;
}

const PRESET_OFFSETS_MS: Record<
  Exclude<ExpiryPreset, "never" | "custom">,
  number
> = {
  "1h": 60 * 60 * 1000,
  "1d": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

function toDateTimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function resolveExpiryIso(
  preset: ExpiryPreset,
  customValue: string
): string | null {
  if (preset === "never") return null;
  if (preset === "custom") {
    const parsed = new Date(customValue);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error("Please select a valid custom expiry date and time.");
    }
    return parsed.toISOString();
  }
  return new Date(Date.now() + PRESET_OFFSETS_MS[preset]).toISOString();
}

function deriveShareStatus(item: ShareItem, nowMs: number): ShareStatus {
  if (item.revokedAt || item.status === "revoked") return "revoked";
  if (item.expiresAt && new Date(item.expiresAt).getTime() <= nowMs) {
    return "expired";
  }
  return item.status ?? "active";
}

export function SharePanel({
  documentId,
  initialShares,
  fetchOnMount = false,
  embedded = false,
  onChanged,
}: {
  documentId: string;
  initialShares: ShareItem[];
  fetchOnMount?: boolean;
  embedded?: boolean;
  onChanged?: () => void;
}) {
  const [liveShares, setLiveShares] = useState<ShareItem[] | null>(null);
  const [loadingShares, setLoadingShares] = useState(fetchOnMount);
  const shares = liveShares ?? initialShares;

  const [email, setEmail] = useState("");
  const [permission, setPermission] = useState<SharePermission>("view");
  const [expiresPreset, setExpiresPreset] = useState<ExpiryPreset>("never");
  const [customExpiry, setCustomExpiry] = useState("");
  const [minDateTimeLocal, setMinDateTimeLocal] = useState("");

  const [editingShareId, setEditingShareId] = useState<string | null>(null);
  const [editPreset, setEditPreset] = useState<ExpiryPreset>("1d");
  const [editCustomExpiry, setEditCustomExpiry] = useState("");

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const broadcast = useBroadcastLiveEvent();

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => clearInterval(timer);
  }, []);

  const fetchSharesOnly = useCallback(async () => {
    try {
      const res = await fetch(`/api/documents/${documentId}/shares`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setLiveShares(data.shares ?? []);
      }
    } finally {
      setLoadingShares(false);
    }
  }, [documentId]);

  useEffect(() => {
    if (!fetchOnMount) return;
    let active = true;
    fetch(`/api/documents/${documentId}/shares`, { cache: "no-store" })
      .then(async (res) => {
        if (!active) return;
        if (res.ok) {
          const data = await res.json();
          setLiveShares(data.shares ?? []);
        }
      })
      .finally(() => {
        if (active) setLoadingShares(false);
      });
    return () => {
      active = false;
    };
  }, [documentId, fetchOnMount]);

  useLiveSync(fetchSharesOnly, {
    documentId,
    eventTypes: [
      "share:created",
      "share:updated",
      "share:revoked",
      "document:deleted",
    ],
  });

  async function refreshShares() {
    await fetchSharesOnly();
    onChanged?.();
  }

  function handlePresetChange(next: ExpiryPreset) {
    setExpiresPreset(next);
    if (next === "custom") {
      const now = new Date();
      setMinDateTimeLocal(toDateTimeLocalValue(now));
      if (!customExpiry) {
        setCustomExpiry(
          toDateTimeLocalValue(new Date(now.getTime() + 60 * 60 * 1000))
        );
      }
    }
  }

  function handleToggleEditor(item: ShareItem, status: ShareStatus) {
    if (editingShareId === item.id) {
      setEditingShareId(null);
      return;
    }
    const now = new Date();
    setMinDateTimeLocal(toDateTimeLocalValue(now));
    setEditingShareId(item.id);
    setEditPreset(status === "expired" ? "1d" : "1h");
    if (item.expiresAt && new Date(item.expiresAt).getTime() > now.getTime()) {
      setEditCustomExpiry(toDateTimeLocalValue(new Date(item.expiresAt)));
    } else {
      setEditCustomExpiry(
        toDateTimeLocalValue(new Date(now.getTime() + 24 * 60 * 60 * 1000))
      );
    }
  }

  async function handleGrant(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const expiresAt = resolveExpiryIso(expiresPreset, customExpiry);
      const res = await fetch(`/api/documents/${documentId}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, permission, expiresAt }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body?.error?.message || "Failed to grant access");
        return;
      }
      setEmail("");
      setExpiresPreset("never");
      setCustomExpiry("");
      broadcast({ type: "share:created", documentId });
      await refreshShares();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Network error while granting share"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleChangePermission(
    shareId: string,
    nextPermission: SharePermission
  ) {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(
        `/api/documents/${documentId}/shares/${shareId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ permission: nextPermission }),
        }
      );
      if (!res.ok) {
        const body = await res.json();
        setError(body?.error?.message || "Failed to update permission");
        return;
      }
      broadcast({ type: "share:updated", documentId, shareId });
      await refreshShares();
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveExpiry(shareId: string) {
    setError(null);
    setBusy(true);
    try {
      const nextExpiresAt = resolveExpiryIso(editPreset, editCustomExpiry);
      const res = await fetch(
        `/api/documents/${documentId}/shares/${shareId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expiresAt: nextExpiresAt }),
        }
      );
      if (!res.ok) {
        const body = await res.json();
        setError(body?.error?.message || "Failed to update expiry");
        return;
      }
      setEditingShareId(null);
      broadcast({ type: "share:updated", documentId, shareId });
      await refreshShares();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update share expiry"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(shareId: string) {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(
        `/api/documents/${documentId}/shares/${shareId}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const body = await res.json();
        setError(body?.error?.message || "Failed to revoke share");
        return;
      }
      if (editingShareId === shareId) {
        setEditingShareId(null);
      }
      broadcast({
        type: "share:revoked",
        documentId,
        shareId,
        reason: "owner_revoked",
      });
      await refreshShares();
    } finally {
      setBusy(false);
    }
  }

  const activeOrExpiredShares = shares.filter(
    (s) => deriveShareStatus(s, nowMs) !== "revoked"
  );

  return (
    <div className={embedded ? "" : "tv-card p-6"}>
      {!embedded && (
        <>
          <h3 className="text-[16px] font-semibold text-[#111111]">
            Access &amp; Sharing
          </h3>
          <p className="mt-1 text-[13px] text-[#667085]">
            Grant access to registered TrustVault users with an optional expiry.
            Revoking or expiring stops access immediately.
          </p>
        </>
      )}

      {embedded && (
        <p className="text-[13px] text-[#667085]">
          Grant access to registered TrustVault users with an optional expiry.
          Revoking or expiring stops access immediately.
        </p>
      )}

      <ShareGrantForm
        email={email}
        permission={permission}
        expiresPreset={expiresPreset}
        customExpiry={customExpiry}
        minDateTimeLocal={minDateTimeLocal}
        busy={busy}
        onEmailChange={setEmail}
        onPermissionChange={setPermission}
        onPresetChange={handlePresetChange}
        onCustomExpiryChange={setCustomExpiry}
        onSubmit={handleGrant}
      />

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]"
        >
          {error}
        </p>
      )}

      <div className="mt-5 space-y-2.5">
        {loadingShares ? (
          <div className="space-y-2">
            <div className="h-14 animate-pulse rounded-xl bg-[#F3F4F6]" />
            <div className="h-14 animate-pulse rounded-xl bg-[#F3F4F6]" />
          </div>
        ) : activeOrExpiredShares.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#F9FAFB] px-4 py-4 text-[13px] text-[#667085]">
            No active or expired shares (private to owner). Revoked shares are
            recorded in Audit Logs.
          </p>
        ) : (
          activeOrExpiredShares.map((item) => (
            <ShareListRow
              key={item.id}
              item={item}
              status={deriveShareStatus(item, nowMs)}
              nowMs={nowMs}
              busy={busy}
              isEditing={editingShareId === item.id}
              editPreset={editPreset}
              editCustomExpiry={editCustomExpiry}
              minDateTimeLocal={minDateTimeLocal}
              onChangePermission={handleChangePermission}
              onToggleEditor={handleToggleEditor}
              onRevoke={handleRevoke}
              onEditPresetChange={(next) => {
                setEditPreset(next);
                if (next === "custom") {
                  setMinDateTimeLocal(toDateTimeLocalValue(new Date()));
                }
              }}
              onEditCustomExpiryChange={setEditCustomExpiry}
              onSaveExpiry={handleSaveExpiry}
              onCancelEdit={() => setEditingShareId(null)}
            />
          ))
        )}
      </div>
    </div>
  );
}
