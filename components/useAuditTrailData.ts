"use client";

import { useCallback, useEffect, useState } from "react";
import { useLiveSync } from "@/components/RealtimeProvider";
import type { UnifiedAuditRow } from "@/components/AuditTable";
import type {
  AuditSummaryRange,
  AuditSummaryResult,
} from "@/lib/audit/summary";

export interface OwnedDocOption {
  id: string;
  title: string;
}

export interface VerifyResult {
  ok: boolean;
  totalEntries: number;
  headHash: string | null;
  brokenSeq: number | null;
  reason: string | null;
  checkpointSeq?: number | null;
  previousBrokenSeq?: number | null;
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportAuditRowsCsv(
  rows: UnifiedAuditRow[],
  range: AuditSummaryRange
): void {
  const header = ["Status", "Item", "Action", "User", "Time"];
  const lines = [header.map(escapeCsvCell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.status,
        r.item,
        r.actionLabel,
        r.user,
        new Date(r.timestamp).toISOString(),
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }

  const blob = new Blob([lines.join("\n")], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `trustvault-audit-${range}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function extractRepairErrorMessage(
  data: {
    error?: string | { code?: string; message?: string };
    message?: string;
  } | null
): string {
  if (typeof data?.error === "string") return data.error;
  if (typeof data?.error?.message === "string") return data.error.message;
  if (typeof data?.message === "string") return data.message;
  return "Could not repair audit hash chain.";
}

export function useAuditTrailData(params: {
  isAdmin: boolean;
  ownedDocs: OwnedDocOption[];
  range: AuditSummaryRange;
  selectedDocId: string;
}) {
  const { isAdmin, ownedDocs, range, selectedDocId } = params;

  const [liveDocs, setLiveDocs] = useState<OwnedDocOption[] | null>(null);
  const [summary, setSummary] = useState<AuditSummaryResult | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);
  const [repairConfirmOpen, setRepairConfirmOpen] = useState(false);
  const [repairing, setRepairing] = useState(false);
  const [repairError, setRepairError] = useState<string | null>(null);
  const [tableRefreshKey, setTableRefreshKey] = useState(0);

  const fetchSummary = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ range });
      if (selectedDocId) qs.set("documentId", selectedDocId);
      const res = await fetch(`/api/audit/summary?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        setSummary((await res.json()) as AuditSummaryResult);
      }
    } catch {
      // Ignore transient network errors during background/live refreshes
    } finally {
      setSummaryLoading(false);
    }
  }, [range, selectedDocId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setSummaryLoading(true);
      void fetchSummary();
    });
    return () => {
      active = false;
    };
  }, [fetchSummary]);

  const handleVerify = useCallback(async () => {
    if (!isAdmin) return;
    setVerifying(true);
    try {
      const res = await fetch("/api/audit/verify", { cache: "no-store" });
      if (res.ok || res.status === 409) {
        setVerifyResult((await res.json()) as VerifyResult);
      }
    } catch {
      // Ignore transient network errors when checking chain status
    } finally {
      setVerifying(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void handleVerify();
    });
    return () => {
      active = false;
    };
  }, [isAdmin, handleVerify]);

  const handleRepair = useCallback(async () => {
    if (!isAdmin) return;
    setRepairing(true);
    setRepairError(null);
    try {
      const res = await fetch("/api/audit/repair", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setRepairError(extractRepairErrorMessage(data));
        return;
      }
      if (data?.verification) {
        setVerifyResult(data.verification as VerifyResult);
      } else {
        await handleVerify();
      }
      setRepairConfirmOpen(false);
      setTableRefreshKey((prev) => prev + 1);
      void fetchSummary();
    } catch {
      setRepairError("Network error while repairing audit chain.");
    } finally {
      setRepairing(false);
    }
  }, [fetchSummary, handleVerify, isAdmin]);

  const refreshDocOptions = useCallback(async () => {
    if (isAdmin) return;
    try {
      const res = await fetch("/api/documents?scope=owned", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setLiveDocs(
        (data.documents ?? []).map((d: { id: string; title: string }) => ({
          id: d.id,
          title: d.title,
        }))
      );
    } catch {
      // Ignore transient errors
    }
  }, [isAdmin]);

  useLiveSync(
    () => {
      void fetchSummary();
      void refreshDocOptions();
    },
    {
      eventTypes: [
        "audit:created",
        "document:created",
        "document:deleted",
        "share:created",
        "share:updated",
        "share:revoked",
      ],
    }
  );

  return {
    docs: liveDocs ?? ownedDocs,
    summary,
    summaryLoading,
    verifying,
    verifyResult,
    repairConfirmOpen,
    setRepairConfirmOpen,
    repairing,
    repairError,
    setRepairError,
    tableRefreshKey,
    handleVerify,
    handleRepair,
  };
}
