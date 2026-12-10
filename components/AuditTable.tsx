"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "@neon/realtime-react";
import type { SealedLiveQuery } from "@neon/realtime/client";
import {
  AlertCircle,
  Clock,
  LogIn,
  LogOut,
  Search,
  ShieldAlert,
} from "lucide-react";
import { useLiveSync, useRealtimeEnabled } from "./RealtimeProvider";
import type { AuditDashboardTab } from "@/lib/audit/summary";

export interface AuditEntryItem {
  seq: number;
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  documentId: string | null;
  documentTitle?: string | null;
  shareId: string | null;
  metadata: Record<string, unknown>;
  entryHash: string;
  createdAt: string;
}

export interface ExpiredShareItem {
  id: string;
  documentId: string;
  documentTitle: string;
  granteeId: string;
  granteeEmail: string;
  grantedByEmail: string | null;
  permission: string;
  expiresAt: string;
}

export interface SessionAuditItem {
  seq: number;
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  action: "login" | "logout" | string;
  metadata: Record<string, unknown>;
  entryHash: string;
  createdAt: string;
}

export interface UnifiedAuditRow {
  key: string;
  seq: number | null;
  timestamp: string;
  status: "Allowed" | "Denied" | "Expired";
  actionCode: string;
  actionLabel: string;
  item: string;
  user: string;
  entryHash: string | null;
}

const ALLOWED_ACTIONS = new Set([
  "view",
  "download",
  "upload",
  "share",
  "revoke",
  "login",
  "logout",
  "password_changed",
  "sessions_revoked",
  "delete",
]);

function formatActionLabel(row: AuditEntryItem): string {
  switch (row.action) {
    case "upload":
      return "Uploaded";
    case "view":
      return row.metadata?.viewOnceConsumed ? "Viewed (view once)" : "Viewed";
    case "download":
      return "Downloaded";
    case "share":
      return row.metadata?.change === "updated"
        ? "Updated share"
        : "Shared";
    case "revoke":
      return "Revoked share";
    case "delete":
      return "Deleted";
    case "access_denied":
      return "Access denied";
    case "login":
      return "Signed in";
    case "logout":
      return "Signed out";
    case "login_failed":
      return "Failed sign-in";
    case "password_changed":
      return "Changed password";
    case "sessions_revoked":
      return "Signed out devices";
    default:
      return row.action;
  }
}

function formatSessionSource(metadata: Record<string, unknown>, action: string): string {
  const source = typeof metadata?.source === "string" ? metadata.source : null;
  if (action === "login") {
    if (source === "auth_api_signup") return "Account registration";
    if (source === "auth_api_signin") return "Email sign-in";
    return "Session verified";
  }
  if (action === "logout") {
    if (source === "dashboard_signout") return "Dashboard sign-out";
    if (source === "auth_api_signout") return "Session sign-out";
    return "Signed out";
  }
  return "Account session";
}

function formatAccountItemLabel(row: AuditEntryItem): string {
  switch (row.action) {
    case "login":
      return `Account session (${formatSessionSource(row.metadata, "login")})`;
    case "logout":
      return `Account session (${formatSessionSource(row.metadata, "logout")})`;
    case "login_failed":
      return "Failed authentication";
    case "password_changed":
      return "Account password";
    case "sessions_revoked":
      return "Device sessions";
    default:
      return "Account event";
  }
}

function formatLocalTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString();
}

function NeonAuditPing({
  sealedQuery,
  refreshQuery,
  onChange,
  onError,
}: {
  sealedQuery: SealedLiveQuery<AuditEntryItem>;
  refreshQuery: () => Promise<SealedLiveQuery<AuditEntryItem>>;
  onChange: () => void;
  onError: () => void;
}) {
  const { data, status } = useLiveQuery(sealedQuery, { refreshQuery });

  useEffect(() => {
    if (status === "error") onError();
  }, [status, onError]);

  useEffect(() => {
    if (data) onChange();
  }, [data, onChange]);

  return null;
}

function NeonAuditListener({ onChange }: { onChange: () => void }) {
  const [failed, setFailed] = useState(false);
  const [sealedQuery, setSealedQuery] =
    useState<SealedLiveQuery<AuditEntryItem> | null>(null);

  const requestSealedQuery = useCallback(async () => {
    const res = await fetch("/api/realtime/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ limit: 50 }),
    });
    if (!res.ok) throw new Error("Failed to seal audit query");
    const data = await res.json();
    if (!data?.sealedQuery) throw new Error("Missing sealedQuery");
    return data.sealedQuery as SealedLiveQuery<AuditEntryItem>;
  }, []);

  useEffect(() => {
    if (failed) return;
    let active = true;
    requestSealedQuery()
      .then((q) => {
        if (active) setSealedQuery(q);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [failed, requestSealedQuery]);

  const handleError = useCallback(() => setFailed(true), []);

  if (failed || !sealedQuery) return null;

  return (
    <NeonAuditPing
      sealedQuery={sealedQuery}
      refreshQuery={requestSealedQuery}
      onChange={onChange}
      onError={handleError}
    />
  );
}

export function AuditTable({
  endpoint,
  documentId,
  enableRealtime = true,
  isAdmin = false,
  currentUserEmail,
  activeTab = "authorized",
  brokenSeq = null,
  searchQuery,
  onSearchChange,
  searchInputRef,
  onFilteredRowsChange,
}: {
  endpoint: string;
  documentId?: string;
  enableRealtime?: boolean;
  isAdmin?: boolean;
  currentUserEmail?: string;
  activeTab?: AuditDashboardTab;
  brokenSeq?: number | null;
  searchQuery?: string;
  onSearchChange?: (next: string) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onFilteredRowsChange?: (rows: UnifiedAuditRow[]) => void;
}) {
  const realtimeConfigured = useRealtimeEnabled();
  const [entries, setEntries] = useState<AuditEntryItem[]>([]);
  const [expiredShares, setExpiredShares] = useState<ExpiredShareItem[]>([]);
  const [sessionEvents, setSessionEvents] = useState<SessionAuditItem[]>([]);
  const [selectedSessionEmail, setSelectedSessionEmail] = useState<string>(
    currentUserEmail ?? ""
  );
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState(50);
  const [hasMore, setHasMore] = useState(false);
  const [internalSearch, setInternalSearch] = useState("");

  const query = searchQuery !== undefined ? searchQuery : internalSearch;
  const setQuery = onSearchChange ?? setInternalSearch;

  const buildPageEndpoint = useCallback(
    (nextLimit: number) => {
      const sep = endpoint.includes("?") ? "&" : "?";
      const actionParam =
        activeTab === "alerts" ? "&action=access_denied" : "";
      return `${endpoint}${sep}limit=${nextLimit}&offset=0${actionParam}`;
    },
    [activeTab, endpoint]
  );

  const fetchEntries = useCallback(
    async (requestedLimit = limit) => {
      try {
        setError(null);
        const res = await fetch(buildPageEndpoint(requestedLimit), {
          cache: "no-store",
        });
        if (!res.ok) {
          setError("Could not load audit activity.");
          return;
        }
        const data = await res.json();
        const nextEntries = (data.entries ?? []) as AuditEntryItem[];
        setEntries(nextEntries);
        setExpiredShares(data.expiredShares ?? []);
        setSessionEvents((data.sessionEvents ?? []) as SessionAuditItem[]);
        setHasMore(nextEntries.length >= requestedLimit && requestedLimit < 100);
      } catch {
        setError("Network error while loading audit activity.");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [buildPageEndpoint, limit]
  );

  useEffect(() => {
    setLoading(true);
    void fetchEntries(limit);
  }, [fetchEntries, limit]);

  useLiveSync(() => fetchEntries(limit), {
    documentId,
    eventTypes: [
      "audit:created",
      "document:created",
      "document:deleted",
      "share:created",
      "share:updated",
      "share:revoked",
    ],
    enabled: enableRealtime,
  });

  const unifiedRows = useMemo<UnifiedAuditRow[]>(() => {
    const auditRows: UnifiedAuditRow[] = entries.map((row) => {
      const isDenied =
        row.action === "access_denied" || row.action === "login_failed";
      return {
        key: `audit-${row.seq}`,
        seq: row.seq,
        timestamp: row.createdAt,
        status: isDenied ? "Denied" : "Allowed",
        actionCode: row.action,
        actionLabel: formatActionLabel(row),
        item: row.documentTitle
          ? row.documentTitle
          : row.documentId
            ? "(deleted document)"
            : formatAccountItemLabel(row),
        user: row.actorEmail || row.actorId || "System",
        entryHash: row.entryHash,
      };
    });

    const expiredRows: UnifiedAuditRow[] =
      activeTab === "protected"
        ? expiredShares.map((s) => ({
            key: `expired-${s.id}-${s.expiresAt}`,
            seq: null,
            timestamp: s.expiresAt,
            status: "Expired",
            actionCode: "expired",
            actionLabel: "Share expired",
            item: s.documentTitle || "(deleted document)",
            user: s.granteeEmail,
            entryHash: null,
          }))
        : [];

    let combined = [...auditRows, ...expiredRows].sort((a, b) => {
      const diff =
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      if (diff !== 0) return diff;
      return (b.seq ?? 0) - (a.seq ?? 0);
    });

    if (activeTab === "authorized") {
      combined = combined.filter((r) => ALLOWED_ACTIONS.has(r.actionCode));
    } else if (activeTab === "protected") {
      combined = combined.filter(
        (r) =>
          r.actionCode === "share" ||
          r.actionCode === "revoke" ||
          r.actionCode === "upload" ||
          r.actionCode === "expired"
      );
    } else if (activeTab === "alerts") {
      combined = combined.filter(
        (r) =>
          r.actionCode === "access_denied" || r.actionCode === "login_failed"
      );
    }

    const q = query.trim().toLowerCase();
    if (q) {
      combined = combined.filter(
        (r) =>
          r.item.toLowerCase().includes(q) ||
          r.user.toLowerCase().includes(q) ||
          r.actionLabel.toLowerCase().includes(q) ||
          (r.seq !== null && `#${r.seq}`.includes(q))
      );
    }

    return combined;
  }, [activeTab, entries, expiredShares, query]);

  useEffect(() => {
    onFilteredRowsChange?.(unifiedRows);
  }, [onFilteredRowsChange, unifiedRows]);

  const sessionUserEmails = useMemo(() => {
    const unique = new Set<string>();
    if (currentUserEmail) unique.add(currentUserEmail);
    for (const ev of sessionEvents) {
      if (ev.actorEmail) unique.add(ev.actorEmail);
    }
    return Array.from(unique);
  }, [currentUserEmail, sessionEvents]);

  const activeSessionEmail = useMemo(() => {
    if (!isAdmin) return currentUserEmail || sessionUserEmails[0] || "";
    const q = query.trim().toLowerCase();
    if (q) {
      const matched = sessionUserEmails.find((email) =>
        email.toLowerCase().includes(q)
      );
      if (matched) return matched;
    }
    if (
      selectedSessionEmail &&
      sessionUserEmails.includes(selectedSessionEmail)
    ) {
      return selectedSessionEmail;
    }
    return currentUserEmail || sessionUserEmails[0] || "";
  }, [isAdmin, currentUserEmail, sessionUserEmails, query, selectedSessionEmail]);

  const userSessionHistory = useMemo(() => {
    const scoped =
      isAdmin && activeSessionEmail
        ? sessionEvents.filter(
            (ev) =>
              (ev.actorEmail || "").toLowerCase() ===
              activeSessionEmail.toLowerCase()
          )
        : sessionEvents;
    const logins = scoped.filter((ev) => ev.action === "login");
    const logouts = scoped.filter((ev) => ev.action === "logout");
    return {
      scoped,
      latestLogin: logins[0] ?? null,
      previousLogin: logins[1] ?? null,
      latestLogout: logouts[0] ?? null,
      previousLogout: logouts[1] ?? null,
    };
  }, [isAdmin, activeSessionEmail, sessionEvents]);

  const showSessionPanel =
    !documentId &&
    (endpoint.startsWith("/api/audit/mine") || endpoint === "/api/audit");

  return (
    <div className="space-y-4">
      {showSessionPanel && (
        <section
          aria-label="User login and logout history"
          className="dash-panel overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Clock
                  size={15}
                  strokeWidth={1.75}
                  aria-hidden="true"
                  className="text-[var(--accent-teal)]"
                />
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  User login &amp; logout history
                </h2>
              </div>
              <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                {activeSessionEmail
                  ? `Session sign-in and sign-out records for ${activeSessionEmail}`
                  : "Current and previous sign-in and sign-out timestamps"}
              </p>
            </div>

            {isAdmin && sessionUserEmails.length > 1 && (
              <div>
                <label htmlFor="audit-session-user" className="sr-only">
                  Select user session history
                </label>
                <select
                  id="audit-session-user"
                  value={activeSessionEmail}
                  onChange={(e) => setSelectedSessionEmail(e.target.value)}
                  className="dash-input max-w-[240px] py-1.5 text-xs"
                >
                  {sessionUserEmails.map((email) => (
                    <option key={email} value={email}>
                      {email}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {loading ? (
            <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-20 rounded-xl bg-[var(--bg-panel-elevated)]/60"
                />
              ))}
            </div>
          ) : (
            <div className="space-y-4 p-5">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    label: "Latest login",
                    event: userSessionHistory.latestLogin,
                    emptyText: "No login recorded yet",
                    kind: "login" as const,
                  },
                  {
                    label: "Previous login",
                    event: userSessionHistory.previousLogin,
                    emptyText: "No previous login recorded",
                    kind: "login" as const,
                  },
                  {
                    label: "Latest logout",
                    event: userSessionHistory.latestLogout,
                    emptyText: "No logout recorded yet",
                    kind: "logout" as const,
                  },
                  {
                    label: "Previous logout",
                    event: userSessionHistory.previousLogout,
                    emptyText: "No previous logout recorded",
                    kind: "logout" as const,
                  },
                ].map((slot) => (
                  <div
                    key={slot.label}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel-elevated)]/50 px-4 py-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--text-secondary)]">
                        {slot.label}
                      </span>
                      {slot.kind === "login" ? (
                        <LogIn
                          size={14}
                          strokeWidth={1.75}
                          aria-hidden="true"
                          className="text-[var(--accent-teal)]"
                        />
                      ) : (
                        <LogOut
                          size={14}
                          strokeWidth={1.75}
                          aria-hidden="true"
                          className="text-[var(--accent-purple)]"
                        />
                      )}
                    </div>
                    {slot.event ? (
                      <>
                        <p className="tabular-nums mt-2 text-sm font-semibold text-[var(--text-primary)]">
                          {formatLocalTimestamp(slot.event.createdAt)}
                        </p>
                        <p className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                          <span className="truncate">
                            {formatSessionSource(
                              slot.event.metadata ?? {},
                              slot.event.action
                            )}
                          </span>
                          <span className="tabular-nums shrink-0 font-mono">
                            #{slot.event.seq}
                          </span>
                        </p>
                      </>
                    ) : (
                      <p className="mt-2 text-xs text-[var(--text-muted)]">
                        {slot.emptyText}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {userSessionHistory.scoped.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel-elevated)]/30">
                  <table className="w-full min-w-[540px] text-left text-xs">
                    <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                      <tr>
                        <th scope="col" className="px-4 py-2.5 font-medium">
                          Event
                        </th>
                        <th scope="col" className="px-4 py-2.5 font-medium">
                          Details
                        </th>
                        <th scope="col" className="px-4 py-2.5 font-medium">
                          Time
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-2.5 text-right font-medium"
                        >
                          Entry
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {userSessionHistory.scoped.slice(0, 8).map((ev) => {
                        const isLogin = ev.action === "login";
                        return (
                          <tr
                            key={`session-${ev.seq}`}
                            className="hover:bg-[var(--bg-panel-elevated)]/40"
                          >
                            <td className="whitespace-nowrap px-4 py-2.5">
                              <span
                                className={`inline-flex items-center gap-2 font-medium ${
                                  isLogin
                                    ? "text-[var(--accent-teal)]"
                                    : "text-[var(--text-primary)]"
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`h-2 w-2 rounded-full ${
                                    isLogin
                                      ? "bg-[var(--accent-teal)]"
                                      : "bg-[var(--accent-purple)]"
                                  }`}
                                />
                                <span>
                                  {isLogin ? "Signed in" : "Signed out"}
                                </span>
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-[var(--text-secondary)]">
                              {formatSessionSource(ev.metadata ?? {}, ev.action)}
                            </td>
                            <td className="tabular-nums whitespace-nowrap px-4 py-2.5 text-[var(--text-primary)]">
                              {formatLocalTimestamp(ev.createdAt)}
                            </td>
                            <td className="tabular-nums whitespace-nowrap px-4 py-2.5 text-right font-mono">
                              <span className="text-[var(--text-primary)]">
                                #{ev.seq}
                              </span>
                              <span className="ml-2 text-[var(--text-muted)]">
                                {ev.entryHash.slice(0, 8)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <section aria-label="Recent activity" className="dash-panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
        <div className="flex items-center gap-3">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Recent activity
          </h2>
          <span className="tabular-nums rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel-elevated)] px-2.5 py-0.5 text-xs text-[var(--text-secondary)]">
            {unifiedRows.length}
          </span>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            size={15}
            strokeWidth={1.75}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <label htmlFor="audit-table-search" className="sr-only">
            Filter activity by document, user, or action
          </label>
          <input
            ref={searchInputRef}
            id="audit-table-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search document, user, or action"
            className="dash-input pl-9"
          />
        </div>
      </div>

      {enableRealtime && realtimeConfigured && (
        <NeonAuditListener onChange={() => void fetchEntries(limit)} />
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--accent-red)]/10 px-5 py-3 text-xs text-[var(--accent-red)]"
        >
          <span className="flex items-center gap-2">
            <AlertCircle size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={() => void fetchEntries(limit)}
            className="dash-pill text-xs"
          >
            Try again
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-2 p-5" aria-label="Loading audit activity">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-10 w-full rounded-lg bg-[var(--bg-panel-elevated)]/60"
            />
          ))}
        </div>
      ) : unifiedRows.length === 0 ? (
        <div className="p-8 text-center text-sm text-[var(--text-secondary)]">
          No activity in this period.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-panel-elevated)]/60 text-[var(--text-secondary)]">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Item
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Action
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  User
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Time
                </th>
                <th scope="col" className="px-5 py-3 text-right font-medium">
                  Entry
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {unifiedRows.map((row) => {
                const isAfterBreak =
                  typeof brokenSeq === "number" &&
                  row.seq !== null &&
                  row.seq >= brokenSeq;

                return (
                  <tr
                    key={row.key}
                    className={
                      isAfterBreak
                        ? "border-l-2 border-[var(--accent-red)] bg-[var(--accent-red)]/10"
                        : "transition-colors hover:bg-[var(--bg-panel-elevated)]/40"
                    }
                  >
                    <td className="whitespace-nowrap px-5 py-3">
                      <span
                        className={`inline-flex items-center gap-2 font-medium ${
                          row.status === "Allowed"
                            ? "text-[var(--accent-teal)]"
                            : row.status === "Denied"
                              ? "text-[var(--accent-red)]"
                              : "text-[var(--accent-amber)]"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`h-2 w-2 rounded-full ${
                            row.status === "Allowed"
                              ? "bg-[var(--accent-teal)]"
                              : row.status === "Denied"
                                ? "bg-[var(--accent-red)]"
                                : "bg-[var(--accent-amber)]"
                          }`}
                        />
                        <span>{row.status}</span>
                      </span>
                    </td>

                    <td
                      className="max-w-[200px] truncate px-4 py-3 font-medium text-[var(--text-primary)]"
                      title={row.item}
                    >
                      {row.item}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-[var(--text-secondary)]">
                      {row.actionLabel}
                    </td>

                    <td
                      className="max-w-[190px] truncate px-4 py-3 text-[var(--text-secondary)]"
                      title={row.user}
                    >
                      {row.user}
                    </td>

                    <td className="tabular-nums whitespace-nowrap px-4 py-3 text-[var(--text-secondary)]">
                      {new Date(row.timestamp).toLocaleString()}
                    </td>

                    <td className="tabular-nums whitespace-nowrap px-5 py-3 text-right font-mono">
                      {row.seq !== null ? (
                        <span className="inline-flex items-center gap-2">
                          {isAfterBreak && (
                            <span
                              title="Entry at or after integrity break"
                              className="inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-[var(--accent-red)]"
                            >
                              <ShieldAlert
                                size={13}
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                              <span>
                                {row.seq === brokenSeq
                                  ? "Break"
                                  : "Unverified"}
                              </span>
                            </span>
                          )}
                          <span className="text-[var(--text-primary)]">
                            #{row.seq}
                          </span>
                          <span className="text-[var(--text-muted)]">
                            {row.entryHash ? row.entryHash.slice(0, 8) : ""}
                          </span>
                        </span>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {hasMore && !loading && (
        <div className="border-t border-[var(--border-subtle)] px-5 py-3 text-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => {
              setLoadingMore(true);
              setLimit((prev) => Math.min(prev + 50, 100));
            }}
            className="dash-pill text-xs"
          >
            {loadingMore ? "Loading..." : "Load more"}
          </button>
        </div>
      )}
      </section>
    </div>
  );
}
