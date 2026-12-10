"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "@neon/realtime-react";
import type { SealedLiveQuery } from "@neon/realtime/client";
import {
  DocumentTable,
  type DocumentListItem,
} from "@/components/DocumentTable";
import { LiveBadge } from "@/components/LiveBadge";
import {
  useLiveSync,
  useRealtimeEnabled,
} from "@/components/RealtimeProvider";

interface LiveSharedRow {
  shareId: string;
  documentId: string;
  expiresAt?: string | null;
}

const MAX_EXPIRY_TIMERS = 20;
const MAX_TIMEOUT_MS = 2_147_483_647;

function NeonSharedPing({
  sealedQuery,
  refreshQuery,
  onChange,
  onError,
}: {
  sealedQuery: SealedLiveQuery<LiveSharedRow>;
  refreshQuery: () => Promise<SealedLiveQuery<LiveSharedRow>>;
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

function NeonSharedListener({ onChange }: { onChange: () => void }) {
  const [failed, setFailed] = useState(false);
  const [sealedQuery, setSealedQuery] =
    useState<SealedLiveQuery<LiveSharedRow> | null>(null);

  const requestSealedQuery = useCallback(async () => {
    const res = await fetch("/api/realtime/shared", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ limit: 50 }),
    });
    if (!res.ok) {
      throw new Error("Failed to seal shared-with-me query");
    }
    const data = await res.json();
    if (!data?.sealedQuery) {
      throw new Error("Missing sealedQuery in response");
    }
    return data.sealedQuery as SealedLiveQuery<LiveSharedRow>;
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
    <NeonSharedPing
      sealedQuery={sealedQuery}
      refreshQuery={requestSealedQuery}
      onChange={onChange}
      onError={handleError}
    />
  );
}

export default function SharedWithMePage() {
  const realtimeConfigured = useRealtimeEnabled();
  const [docs, setDocs] = useState<DocumentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const fetchShared = useCallback(async () => {
    try {
      const res = await fetch("/api/documents?scope=shared", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setDocs(data.documents ?? []);
        setNowMs(Date.now());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchShared();
  }, [fetchShared]);

  useLiveSync(fetchShared, {
    eventTypes: [
      "share:created",
      "share:updated",
      "share:revoked",
      "document:deleted",
    ],
  });

  // Realtime live queries cannot run SQL now(), so hide client-expired rows and
  // schedule capped per-grant expiry timers that hide rows + confirm with server.
  useEffect(() => {
    const now = Date.now();
    const upcoming = docs
      .map((d) => ({
        id: d.id,
        ms: d.expiresAt ? new Date(d.expiresAt).getTime() : NaN,
      }))
      .filter((entry) => !Number.isNaN(entry.ms) && entry.ms > now)
      .sort((a, b) => a.ms - b.ms)
      .slice(0, MAX_EXPIRY_TIMERS);

    const timers: ReturnType<typeof setTimeout>[] = [];
    for (const entry of upcoming) {
      const delay = entry.ms - now;
      if (delay <= MAX_TIMEOUT_MS) {
        timers.push(
          setTimeout(() => {
            setNowMs(Date.now());
            void fetchShared();
          }, delay + 50)
        );
      }
    }

    return () => {
      for (const timer of timers) {
        clearTimeout(timer);
      }
    };
  }, [docs, fetchShared]);

  const visibleDocs = useMemo(
    () =>
      docs.filter((doc) => {
        if (!doc.expiresAt) return true;
        return new Date(doc.expiresAt).getTime() > nowMs;
      }),
    [docs, nowMs]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-white">Shared with me</h1>
          <p className="mt-1 text-sm text-slate-400">
            Active grants only. Newly shared, expired, or revoked documents
            update live.
          </p>
        </div>
        <LiveBadge />
      </div>

      {realtimeConfigured && <NeonSharedListener onChange={fetchShared} />}

      {loading ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-400">
          Loading shared documents...
        </div>
      ) : (
        <DocumentTable documents={visibleDocs} mode="shared" />
      )}
    </div>
  );
}
