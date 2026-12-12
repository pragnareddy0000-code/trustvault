"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "@neon/realtime-react";
import type { SealedLiveQuery } from "@neon/realtime/client";
import { ChevronLeft, ChevronRight, ClipboardList } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import type { AuditDashboardTab } from "@/lib/audit/summary";
import { SessionHistoryPanel } from "./AuditSessionHistory";
import {
  AuditEventDrawer,
  AuditRowsTable,
  AuditTableErrorBanner,
  AuditTableHeader,
} from "./AuditTableParts";
import {
  buildUnifiedAuditRows,
  computeUserSessionHistory,
} from "./auditTableUtils";
import { useLiveSync, useRealtimeEnabled } from "./RealtimeProvider";

const LOGS_PER_PAGE = 10;
const SERVER_BATCH_SIZE = 100;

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
  documentId?: string | null;
  metadata?: Record<string, unknown>;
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
  activeTab = "all",
  brokenSeq = null,
  refreshKey = 0,
  searchQuery,
  onSearchChange,
  searchInputRef,
  onFilteredRowsChange,
  onAllRowsChange,
  showTableSection = true,
  showSessionSection = true,
}: {
  endpoint: string;
  documentId?: string;
  enableRealtime?: boolean;
  isAdmin?: boolean;
  currentUserEmail?: string;
  activeTab?: AuditDashboardTab | "all";
  brokenSeq?: number | null;
  refreshKey?: number;
  searchQuery?: string;
  onSearchChange?: (next: string) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onFilteredRowsChange?: (rows: UnifiedAuditRow[]) => void;
  onAllRowsChange?: (rows: UnifiedAuditRow[]) => void;
  showTableSection?: boolean;
  showSessionSection?: boolean;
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
  const [serverOffset, setServerOffset] = useState(0);
  const [hasMoreServer, setHasMoreServer] = useState(false);
  const [page, setPage] = useState(1);
  const [internalSearch, setInternalSearch] = useState("");
  const [eventFilter, setEventFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedRow, setSelectedRow] = useState<UnifiedAuditRow | null>(null);

  const query = searchQuery ?? internalSearch;
  const setQuery = useCallback(
    (next: string) => {
      setPage(1);
      if (onSearchChange) {
        onSearchChange(next);
      } else {
        setInternalSearch(next);
      }
    },
    [onSearchChange]
  );

  const buildPageEndpoint = useCallback(
    (offset: number) => {
      const sep = endpoint.includes("?") ? "&" : "?";
      const actionParam =
        activeTab === "alerts" ? "&action=access_denied" : "";
      return `${endpoint}${sep}limit=${SERVER_BATCH_SIZE}&offset=${offset}${actionParam}`;
    },
    [activeTab, endpoint]
  );

  const fetchEntries = useCallback(
    async (offset = 0, append = false) => {
      try {
        setError(null);
        const res = await fetch(buildPageEndpoint(offset), {
          cache: "no-store",
        });
        if (!res.ok) {
          setError("Could not load audit activity.");
          return;
        }
        const data = await res.json();
        const nextEntries = (data.entries ?? []) as AuditEntryItem[];
        setEntries((prev) => {
          if (!append) return nextEntries;
          const seen = new Set(prev.map((item) => item.seq));
          const merged = [...prev];
          for (const item of nextEntries) {
            if (!seen.has(item.seq)) merged.push(item);
          }
          return merged;
        });
        if (!append) {
          setExpiredShares(data.expiredShares ?? []);
          setSessionEvents((data.sessionEvents ?? []) as SessionAuditItem[]);
        }
        setServerOffset(offset + nextEntries.length);
        setHasMoreServer(nextEntries.length >= SERVER_BATCH_SIZE);
      } catch {
        setError("Network error while loading audit activity.");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [buildPageEndpoint]
  );

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void fetchEntries(0, false);
    });
    return () => {
      active = false;
    };
  }, [fetchEntries, refreshKey]);

  useLiveSync(() => fetchEntries(0, false), {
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

  const allTimelineRows = useMemo(
    () =>
      buildUnifiedAuditRows({
        entries,
        expiredShares,
        activeTab: "all",
        query: "",
      }),
    [entries, expiredShares]
  );

  useEffect(() => {
    onAllRowsChange?.(allTimelineRows);
  }, [onAllRowsChange, allTimelineRows]);

  const unifiedRows = useMemo(
    () =>
      buildUnifiedAuditRows({
        entries,
        expiredShares,
        activeTab,
        query,
        eventFilter,
        statusFilter,
      }),
    [activeTab, entries, expiredShares, query, eventFilter, statusFilter]
  );

  useEffect(() => {
    onFilteredRowsChange?.(unifiedRows);
  }, [onFilteredRowsChange, unifiedRows]);

  const totalPages = Math.max(1, Math.ceil(unifiedRows.length / LOGS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * LOGS_PER_PAGE;
  const pagedRows = useMemo(
    () => unifiedRows.slice(startIndex, startIndex + LOGS_PER_PAGE),
    [unifiedRows, startIndex]
  );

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
    const matched = q
      ? sessionUserEmails.find((e) => e.toLowerCase().includes(q))
      : undefined;
    if (matched) return matched;
    if (selectedSessionEmail && sessionUserEmails.includes(selectedSessionEmail)) {
      return selectedSessionEmail;
    }
    return currentUserEmail || sessionUserEmails[0] || "";
  }, [isAdmin, currentUserEmail, sessionUserEmails, query, selectedSessionEmail]);

  const userSessionHistory = useMemo(
    () =>
      computeUserSessionHistory(sessionEvents, isAdmin, activeSessionEmail),
    [sessionEvents, isAdmin, activeSessionEmail]
  );

  const showSessionPanel =
    showSessionSection &&
    !documentId &&
    (endpoint.startsWith("/api/audit/mine") || endpoint === "/api/audit");

  return (
    <div className="space-y-5">
      {enableRealtime && realtimeConfigured && (
        <NeonAuditListener onChange={() => void fetchEntries(0, false)} />
      )}

      {showSessionPanel && (
        <SessionHistoryPanel
          loading={loading}
          isAdmin={isAdmin}
          activeSessionEmail={activeSessionEmail}
          sessionUserEmails={sessionUserEmails}
          userSessionHistory={userSessionHistory}
          onSelectSessionEmail={setSelectedSessionEmail}
        />
      )}

      {showTableSection && (
        <section aria-label="Recent audit logs" className="tv-card overflow-hidden">
          <AuditTableHeader
            count={unifiedRows.length}
            query={query}
            onQueryChange={setQuery}
            eventFilter={eventFilter}
            onEventFilterChange={(next) => {
              setPage(1);
              setEventFilter(next);
            }}
            statusFilter={statusFilter}
            onStatusFilterChange={(next) => {
              setPage(1);
              setStatusFilter(next);
            }}
            searchInputRef={searchInputRef}
          />

          {error && (
            <AuditTableErrorBanner
              error={error}
              onRetry={() => void fetchEntries(0, false)}
            />
          )}

          {loading ? (
            <div className="space-y-2.5 p-5" aria-label="Loading audit activity">
              {[0, 1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="h-11 w-full animate-pulse rounded-xl bg-[#F3F4F6]"
                />
              ))}
            </div>
          ) : unifiedRows.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No activity recorded"
              description="Activity will appear here as events are recorded in your vault."
              className="rounded-none border-0"
            />
          ) : (
            <AuditRowsTable
              rows={pagedRows}
              brokenSeq={brokenSeq}
              onSelectRow={setSelectedRow}
            />
          )}

          {!loading && unifiedRows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] px-5 py-3 text-[12px] text-[#667085]">
              <span className="tabular-nums">
                Showing {startIndex + 1}–
                {Math.min(startIndex + LOGS_PER_PAGE, unifiedRows.length)} of{" "}
                {unifiedRows.length}
              </span>

              <div className="flex items-center gap-2">
                {safePage >= totalPages && hasMoreServer && (
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() => {
                      setLoadingMore(true);
                      void fetchEntries(serverOffset, true);
                    }}
                    className="tv-btn-secondary min-h-[32px] px-3 py-1 text-[12px]"
                  >
                    {loadingMore ? "Loading..." : "Load older logs"}
                  </button>
                )}

                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                  className="tv-btn-secondary min-h-[32px] px-2.5 py-1 text-[12px]"
                >
                  <ChevronLeft size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>Previous</span>
                </button>

                <span className="tabular-nums px-1.5 font-medium text-[#111111]">
                  Page {safePage} of {totalPages}
                </span>

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setPage((prev) => Math.min(totalPages, prev + 1))
                  }
                  className="tv-btn-secondary min-h-[32px] px-2.5 py-1 text-[12px]"
                >
                  <span>Next</span>
                  <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      <AuditEventDrawer
        row={selectedRow}
        onClose={() => setSelectedRow(null)}
      />
    </div>
  );
}
