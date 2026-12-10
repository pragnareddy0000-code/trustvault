"use client";

import { useLiveStreamStatus } from "@/components/RealtimeProvider";

export function LiveBadge({ label }: { label?: string }) {
  const status = useLiveStreamStatus();
  const isLive = status === "live";

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-slate-300">
      <span
        className={`h-2 w-2 rounded-full ${
          isLive ? "animate-pulse bg-emerald-400" : "bg-amber-400"
        }`}
      />
      {label ?? (isLive ? "Live" : "Live (syncing)")}
    </span>
  );
}
