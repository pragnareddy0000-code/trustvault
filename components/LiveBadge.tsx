"use client";

import { useLiveStreamStatus } from "@/components/RealtimeProvider";

export function LiveBadge({ label }: { label?: string }) {
  const status = useLiveStreamStatus();
  const isLive = status === "live";

  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-[12px] font-medium text-[#667085]">
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${
          isLive ? "bg-[#15803D]" : "bg-[#D97706]"
        }`}
      />
      <span>{label ?? (isLive ? "Live" : "Syncing")}</span>
    </span>
  );
}
