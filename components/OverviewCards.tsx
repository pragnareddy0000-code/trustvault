"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useLiveSync } from "@/components/RealtimeProvider";

export function OverviewCards({
  initialOwnedCount,
  initialSharedCount,
  isAdmin,
}: {
  initialOwnedCount: number;
  initialSharedCount: number;
  isAdmin: boolean;
}) {
  const [counts, setCounts] = useState({
    ownedCount: initialOwnedCount,
    sharedCount: initialSharedCount,
  });

  const refreshCounts = useCallback(async () => {
    try {
      const res = await fetch("/api/overview", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setCounts({
          ownedCount: Number(data.ownedCount ?? 0),
          sharedCount: Number(data.sharedCount ?? 0),
        });
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useLiveSync(refreshCounts, {
    eventTypes: [
      "document:created",
      "document:deleted",
      "share:created",
      "share:updated",
      "share:revoked",
    ],
  });

  return (
    <div
      className={`grid gap-4 sm:grid-cols-2 ${isAdmin ? "lg:grid-cols-3" : ""}`}
    >
      <Link
        href="/dashboard/my-documents"
        className="dash-panel p-6 transition hover:border-[var(--accent-teal)]/50"
      >
        <div className="text-xs font-medium text-[var(--text-secondary)]">
          Owned documents
        </div>
        <div className="tabular-nums mt-2 text-3xl font-bold text-[var(--text-primary)]">
          {counts.ownedCount}
        </div>
        <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-teal)]">
          <span>Upload, share, revoke</span>
          <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
        </div>
      </Link>

      <Link
        href="/dashboard/shared-with-me"
        className="dash-panel p-6 transition hover:border-[var(--accent-teal)]/50"
      >
        <div className="text-xs font-medium text-[var(--text-secondary)]">
          Shared with me
        </div>
        <div className="tabular-nums mt-2 text-3xl font-bold text-[var(--text-primary)]">
          {counts.sharedCount}
        </div>
        <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-teal)]">
          <span>View or download granted files</span>
          <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
        </div>
      </Link>

      {isAdmin && (
        <Link
          href="/dashboard/audit"
          className="dash-panel p-6 transition hover:border-[var(--accent-teal)]/50"
        >
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Global audit log
          </div>
          <div className="mt-2 text-lg font-semibold text-[var(--text-primary)]">
            Inspect &amp; verify chain
          </div>
          <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-teal)]">
            <span>Open Audit Log Overview</span>
            <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
          </div>
        </Link>
      )}
    </div>
  );
}
