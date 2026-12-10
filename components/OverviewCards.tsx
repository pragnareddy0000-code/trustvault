"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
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
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Link
        href="/dashboard/my-documents"
        className="rounded-xl border border-slate-800 bg-slate-900/70 p-6 transition hover:border-sky-500/40"
      >
        <div className="text-xs font-medium uppercase text-slate-400">
          Owned Documents
        </div>
        <div className="mt-2 text-3xl font-bold text-white">
          {counts.ownedCount}
        </div>
        <div className="mt-2 text-xs text-sky-400">
          Upload, share, revoke &rarr;
        </div>
      </Link>

      <Link
        href="/dashboard/shared-with-me"
        className="rounded-xl border border-slate-800 bg-slate-900/70 p-6 transition hover:border-sky-500/40"
      >
        <div className="text-xs font-medium uppercase text-slate-400">
          Shared With Me
        </div>
        <div className="mt-2 text-3xl font-bold text-white">
          {counts.sharedCount}
        </div>
        <div className="mt-2 text-xs text-sky-400">
          View or download granted files &rarr;
        </div>
      </Link>

      {isAdmin && (
        <Link
          href="/dashboard/audit"
          className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-6 transition hover:border-amber-400/60"
        >
          <div className="text-xs font-medium uppercase text-amber-300">
            Global Audit Trail
          </div>
          <div className="mt-2 text-lg font-semibold text-white">
            Inspect &amp; Verify Chain
          </div>
          <div className="mt-2 text-xs text-amber-300">
            Open admin audit log &rarr;
          </div>
        </Link>
      )}
    </div>
  );
}
