"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "@neon/realtime-react";
import type { SealedLiveQuery } from "@neon/realtime/client";
import { LiveBadge } from "./LiveBadge";
import { useLiveSync, useRealtimeEnabled } from "./RealtimeProvider";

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

interface UnifiedAuditRow {
  key: string;
  seq: number | null;
  timestamp: string;
  action: string;
  actor: string;
  documentLabel: string;
  details: string;
  entryHash: string | null;
}

function formatAuditDetails(row: AuditEntryItem): string {
  const m = row.metadata ?? {};
  const grantee =
    typeof m.grantee === "string"
      ? m.grantee
      : typeof m.granteeEmail === "string"
        ? m.granteeEmail
        : typeof m.granteeId === "string"
          ? m.granteeId
          : null;

  if (row.action === "share") {
    const perm = typeof m.permission === "string" ? m.permission : "";
    const change = m.change === "updated" ? "Updated" : "Shared with";
    const expStr =
      typeof m.expiresAt === "string"
        ? ` • expires ${new Date(m.expiresAt).toLocaleString()}`
        : m.expiresAt === null && m.change === "updated"
          ? " • no expiry"
          : "";
    return `${change} ${grantee ?? "user"}${perm ? ` (${perm})` : ""}${expStr}`;
  }

  if (row.action === "revoke") {
    return `Revoked access${grantee ? ` for ${grantee}` : ""}`;
  }

  if (row.action === "view" || row.action === "download") {
    const perm = typeof m.permission === "string" ? m.permission : "";
    const consumed = m.viewOnceConsumed ? " • view once consumed" : "";
    return `${perm || row.action}${consumed}`;
  }

  if (row.action === "upload" || row.action === "delete") {
    const file =
      typeof m.filename === "string"
        ? m.filename
        : typeof m.originalFilename === "string"
          ? m.originalFilename
          : "";
    return file;
  }

  if (row.action === "access_denied") {
    const op = typeof m.operation === "string" ? m.operation : "access";
    const reason = typeof m.reason === "string" ? m.reason : "denied";
    return `Denied ${op} (${reason})`;
  }

  return "—";
}

function actionBadgeClass(action: string): string {
  switch (action) {
    case "share":
      return "bg-sky-500/15 text-sky-300";
    case "revoke":
      return "bg-red-500/15 text-red-300";
    case "expired":
      return "bg-slate-700/70 text-slate-300";
    case "access_denied":
      return "bg-rose-500/15 text-rose-300";
    case "delete":
      return "bg-amber-500/15 text-amber-300";
    case "upload":
    case "download":
      return "bg-emerald-500/15 text-emerald-300";
    default:
      return "bg-slate-800 text-sky-300";
  }
}

function AuditRows({ rows }: { rows: UnifiedAuditRow[] }) {
  if (rows.length === 0) {
    return (
      <div className="p-6 text-center text-sm text-slate-400">
        No audit entries recorded yet.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-slate-800 bg-slate-950/60 uppercase text-slate-400">
          <tr>
            <th className="px-3 py-2.5">Seq</th>
            <th className="px-3 py-2.5">Time</th>
            <th className="px-3 py-2.5">Action</th>
            <th className="px-3 py-2.5">Actor</th>
            <th className="px-3 py-2.5">Document</th>
            <th className="px-3 py-2.5">Details</th>
            <th className="px-3 py-2.5">Entry Hash</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800">
          {rows.map((row) => (
            <tr key={row.key} className="hover:bg-slate-800/30">
              <td className="px-3 py-2 font-mono text-slate-400">
                {row.seq !== null ? `#${row.seq}` : "—"}
              </td>
              <td className="px-3 py-2 whitespace-nowrap text-slate-300">
                {new Date(row.timestamp).toLocaleString()}
              </td>
              <td className="px-3 py-2">
                <span
                  className={`rounded px-2 py-0.5 font-mono ${actionBadgeClass(row.action)}`}
                >
                  {row.action}
                </span>
              </td>
              <td className="px-3 py-2 text-slate-300">{row.actor}</td>
              <td className="px-3 py-2 text-slate-300">
                {row.documentLabel}
              </td>
              <td className="px-3 py-2 text-slate-400">{row.details || "—"}</td>
              <td className="px-3 py-2 font-mono text-emerald-300/80">
                {row.entryHash ? `${row.entryHash.slice(0, 14)}…` : "expired"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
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
    if (status === "error") {
      onError();
    }
  }, [status, onError]);

  useEffect(() => {
    if (data) {
      onChange();
    }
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
    if (!res.ok) {
      throw new Error("Failed to seal audit query");
    }
    const data = await res.json();
    if (!data?.sealedQuery) {
      throw new Error("Missing sealedQuery in response");
    }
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

  if (failed || !sealedQuery) {
    return null;
  }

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
}: {
  endpoint: string;
  documentId?: string;
  enableRealtime?: boolean;
}) {
  const realtimeConfigured = useRealtimeEnabled();
  const [entries, setEntries] = useState<AuditEntryItem[]>([]);
  const [expiredShares, setExpiredShares] = useState<ExpiredShareItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchEntries = useCallback(async () => {
    try {
      const res = await fetch(endpoint, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setEntries(data.entries ?? []);
        setExpiredShares(data.expiredShares ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    void fetchEntries();
  }, [fetchEntries]);

  useLiveSync(fetchEntries, {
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
    const auditRows: UnifiedAuditRow[] = entries.map((row) => ({
      key: `audit-${row.seq}`,
      seq: row.seq,
      timestamp: row.createdAt,
      action: row.action,
      actor: row.actorEmail || row.actorId || "anonymous",
      documentLabel: row.documentTitle
        ? row.documentTitle
        : row.documentId
          ? `${row.documentId.slice(0, 8)}…`
          : "—",
      details: formatAuditDetails(row),
      entryHash: row.entryHash,
    }));

    const expiredRows: UnifiedAuditRow[] = expiredShares.map((s) => ({
      key: `expired-${s.id}-${s.expiresAt}`,
      seq: null,
      timestamp: s.expiresAt,
      action: "expired",
      actor: s.grantedByEmail || "system",
      documentLabel: s.documentTitle || `${s.documentId.slice(0, 8)}…`,
      details: `Share expired for ${s.granteeEmail} (${s.permission})`,
      entryHash: null,
    }));

    return [...auditRows, ...expiredRows].sort((a, b) => {
      const diff =
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      if (diff !== 0) return diff;
      return (b.seq ?? 0) - (a.seq ?? 0);
    });
  }, [entries, expiredShares]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <h3 className="text-sm font-semibold text-white">Audit Trail</h3>
        {enableRealtime ? (
          <LiveBadge />
        ) : (
          <span className="text-xs text-slate-400">Snapshot</span>
        )}
      </div>

      {enableRealtime && realtimeConfigured && (
        <NeonAuditListener onChange={fetchEntries} />
      )}

      {loading && unifiedRows.length === 0 ? (
        <div className="p-6 text-center text-sm text-slate-400">
          Loading audit trail...
        </div>
      ) : (
        <AuditRows rows={unifiedRows} />
      )}
    </div>
  );
}
