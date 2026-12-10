"use client";

import { useLiveStreamStatus } from "@/components/RealtimeProvider";

export function LiveBadge({ label }: { label?: string }) {
  const status = useLiveStreamStatus();
  const isLive = status === "live";

  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${
          isLive ? "bg-[var(--accent-teal)]" : "bg-[var(--accent-amber)]"
        }`}
      />
      <span>{label ?? (isLive ? "Live" : "Syncing")}</span>
    </span>
  );
}
