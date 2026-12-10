"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  useBroadcastLiveEvent,
  useLiveSync,
} from "@/components/RealtimeProvider";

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

function formatRemainingTime(expiresAtIso: string, nowMs: number): string {
  const diffMs = new Date(expiresAtIso).getTime() - nowMs;
  if (diffMs <= 0) return "Expired";

  const totalMinutes = Math.floor(diffMs / 60_000);
  if (totalMinutes < 1) {
    const secs = Math.max(1, Math.ceil(diffMs / 1000));
    return `Expires in ${secs} s`;
  }

  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const mins = totalMinutes % 60;

  if (days >= 7) {
    return `Expires on ${new Date(expiresAtIso).toLocaleString()}`;
  }
  if (days > 0) {
    return hours > 0
      ? `Expires in ${days} d ${hours} h`
      : `Expires in ${days} d`;
  }
  if (hours > 0) {
    return mins > 0
      ? `Expires in ${hours} h ${mins} min`
      : `Expires in ${hours} h`;
  }
  return `Expires in ${mins} min`;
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
  onChanged,
}: {
  documentId: string;
  initialShares: ShareItem[];
  onChanged?: () => void;
}) {
  const [liveShares, setLiveShares] = useState<ShareItem[] | null>(null);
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

  // Keep relative countdown badges fresh in UI
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => clearInterval(timer);
  }, []);

  const fetchSharesOnly = useCallback(async () => {
    const res = await fetch(`/api/documents/${documentId}/shares`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setLiveShares(data.shares ?? []);
    }
  }, [documentId]);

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

  function openExpiryEditor(item: ShareItem, defaultPreset: ExpiryPreset) {
    const now = new Date();
    setMinDateTimeLocal(toDateTimeLocalValue(now));
    setEditingShareId(item.id);
    setEditPreset(defaultPreset);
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

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
      <h3 className="text-base font-semibold text-white">Access & Sharing</h3>
      <p className="mt-1 text-xs text-slate-400">
        Grant access to registered TrustVault users with an optional expiry.
        Revoking or expiring stops access immediately.
      </p>

      <form onSubmit={handleGrant} className="mt-4 flex flex-wrap gap-3">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="colleague@example.com"
          className="min-w-[200px] flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
        />
        <select
          aria-label="Share permission"
          value={permission}
          onChange={(e) => setPermission(e.target.value as SharePermission)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
        >
          <option value="view">View only</option>
          <option value="view_once">View once</option>
          <option value="download">View + Download</option>
        </select>

        <select
          aria-label="Expires"
          value={expiresPreset}
          onChange={(e) => handlePresetChange(e.target.value as ExpiryPreset)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
        >
          <option value="never">Expires: Never</option>
          <option value="1h">Expires: 1 hour</option>
          <option value="1d">Expires: 1 day</option>
          <option value="7d">Expires: 7 days</option>
          <option value="30d">Expires: 30 days</option>
          <option value="custom">Expires: Custom date & time</option>
        </select>

        {expiresPreset === "custom" && (
          <input
            type="datetime-local"
            required
            aria-label="Custom expiry date and time"
            min={minDateTimeLocal}
            value={customExpiry}
            onChange={(e) => setCustomExpiry(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
        )}

        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
        >
          Share
        </button>
      </form>

      {error && (
        <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </p>
      )}

      <div className="mt-5 space-y-2">
        {(() => {
          const activeOrExpiredShares = shares.filter(
            (s) => deriveShareStatus(s, nowMs) !== "revoked"
          );
          if (activeOrExpiredShares.length === 0) {
            return (
              <p className="text-xs text-slate-500">
                No active or expired shares (private to owner). Revoked shares
                are recorded in the Audit log.
              </p>
            );
          }

          return activeOrExpiredShares.map((s) => {
            const status = deriveShareStatus(s, nowMs);
            const isEditingThis = editingShareId === s.id;

            return (
              <div
                key={s.id}
                className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-white">
                        {s.granteeEmail}
                      </span>

                      {status === "active" && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                          Active
                        </span>
                      )}
                      {status === "expired" && (
                        <span className="rounded-full bg-slate-700/60 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                          Expired
                        </span>
                      )}
                      {status === "revoked" && (
                        <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] font-medium text-red-300">
                          Revoked
                        </span>
                      )}
                    </div>

                    <div className="mt-0.5 text-xs text-slate-400">
                      Granted {new Date(s.createdAt).toLocaleString()}
                      {status === "active" && s.expiresAt && (
                        <>
                          {" • "}
                          <span title={new Date(s.expiresAt).toLocaleString()}>
                            {formatRemainingTime(s.expiresAt, nowMs)}
                          </span>
                        </>
                      )}
                      {status === "active" && !s.expiresAt && " • No expiry"}
                      {status === "expired" && s.expiresAt && (
                        <>
                          {" • Expired "}
                          {new Date(s.expiresAt).toLocaleString()}
                        </>
                      )}
                      {status === "revoked" && s.revokedAt && (
                        <>
                          {" • Revoked "}
                          {new Date(s.revokedAt).toLocaleString()}
                        </>
                      )}
                    </div>
                  </div>

                  {status !== "revoked" && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Permission for ${s.granteeEmail}`}
                        value={s.permission}
                        disabled={busy}
                        onChange={(e) =>
                          handleChangePermission(
                            s.id,
                            e.target.value as SharePermission
                          )
                        }
                        className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
                      >
                        <option value="view">View only</option>
                        <option value="view_once">View once</option>
                        <option value="download">Download</option>
                      </select>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          isEditingThis
                            ? setEditingShareId(null)
                            : openExpiryEditor(
                                s,
                                status === "expired" ? "1d" : "1h"
                              )
                        }
                        className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                      >
                        {status === "expired" ? "Extend" : "Change expiry"}
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRevoke(s.id)}
                        className="rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-xs font-medium text-red-300 hover:bg-red-500/20 disabled:opacity-50"
                      >
                        Revoke
                      </button>
                    </div>
                  )}
                </div>

                {isEditingThis && status !== "revoked" && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-2">
                    <select
                      aria-label={`Updated expiry for ${s.granteeEmail}`}
                      value={editPreset}
                      onChange={(e) => {
                        const next = e.target.value as ExpiryPreset;
                        setEditPreset(next);
                        if (next === "custom") {
                          setMinDateTimeLocal(toDateTimeLocalValue(new Date()));
                        }
                      }}
                      className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
                    >
                      <option value="never">Never (remove expiry)</option>
                      <option value="1h">1 hour from now</option>
                      <option value="1d">1 day from now</option>
                      <option value="7d">7 days from now</option>
                      <option value="30d">30 days from now</option>
                      <option value="custom">Custom date & time</option>
                    </select>

                    {editPreset === "custom" && (
                      <input
                        type="datetime-local"
                        aria-label={`Custom expiry for ${s.granteeEmail}`}
                        min={minDateTimeLocal}
                        value={editCustomExpiry}
                        onChange={(e) => setEditCustomExpiry(e.target.value)}
                        className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
                      />
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSaveExpiry(s.id)}
                      className="rounded-md bg-sky-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setEditingShareId(null)}
                      className="rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            );
          });
        })()}
      </div>
    </div>
  );
}
