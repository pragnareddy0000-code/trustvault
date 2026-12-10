"use client";

import { useCallback, useState } from "react";
import { AuditTable } from "@/components/AuditTable";
import { useLiveSync } from "@/components/RealtimeProvider";

interface OwnedDocOption {
  id: string;
  title: string;
}

interface VerifyResult {
  ok: boolean;
  totalEntries: number;
  headHash: string | null;
  brokenSeq: number | null;
  reason: string | null;
}

export function AuditTrailView({
  isAdmin,
  ownedDocs,
  initialDocumentId,
}: {
  isAdmin: boolean;
  ownedDocs: OwnedDocOption[];
  initialDocumentId?: string;
}) {
  const [liveDocs, setLiveDocs] = useState<OwnedDocOption[] | null>(null);
  const docs = liveDocs ?? ownedDocs;
  const [selectedDocId, setSelectedDocId] = useState<string>(
    initialDocumentId || ""
  );
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);

  const refreshDocOptions = useCallback(async () => {
    if (isAdmin) return;
    try {
      const res = await fetch("/api/documents?scope=owned", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        const nextDocs = (data.documents ?? []).map(
          (d: { id: string; title: string }) => ({
            id: d.id,
            title: d.title,
          })
        );
        setLiveDocs(nextDocs);
      }
    } catch {
      // Ignore transient errors
    }
  }, [isAdmin]);

  useLiveSync(refreshDocOptions, {
    eventTypes: ["document:created", "document:deleted"],
    enabled: !isAdmin,
  });

  async function handleVerify() {
    setVerifying(true);
    try {
      const res = await fetch("/api/audit/verify", { cache: "no-store" });
      const data = await res.json();
      setVerifyResult(data);
    } finally {
      setVerifying(false);
    }
  }

  const endpoint = isAdmin
    ? selectedDocId
      ? `/api/audit?documentId=${encodeURIComponent(selectedDocId)}`
      : "/api/audit"
    : selectedDocId
      ? `/api/documents/${encodeURIComponent(selectedDocId)}/audit`
      : "/api/audit/mine";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">
            {isAdmin ? "Global Audit Trail" : "Audit Trail"}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {isAdmin
              ? "Append-only, SHA-256 hash-chained log across all users and documents."
              : "Append-only, SHA-256 hash-chained activity log for your documents."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {docs.length > 0 && (
            <select
              aria-label="Filter audit by document"
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            >
              <option value="">
                {isAdmin ? "All documents & events" : "All my documents"}
              </option>
              {docs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={handleVerify}
              disabled={verifying}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {verifying ? "Verifying..." : "Verify Hash Chain"}
            </button>
          )}
        </div>
      </div>

      {isAdmin && verifyResult && (
        <div
          className={`rounded-xl border p-4 text-sm ${
            verifyResult.ok
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
              : "border-red-500/40 bg-red-500/10 text-red-200"
          }`}
        >
          {verifyResult.ok ? (
            <div>
              <strong>Chain valid:</strong> {verifyResult.totalEntries} entries
              verified. Head hash:{" "}
              <span className="font-mono text-xs">
                {verifyResult.headHash ?? "empty"}
              </span>
            </div>
          ) : (
            <div>
              <strong>Tamper detected!</strong> Broken at seq #
              {verifyResult.brokenSeq}: {verifyResult.reason}
            </div>
          )}
        </div>
      )}

      <AuditTable
        endpoint={endpoint}
        documentId={selectedDocId || undefined}
        enableRealtime
      />
    </div>
  );
}
