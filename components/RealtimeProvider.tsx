"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { createRealtimeClient } from "@neon/realtime/client";
import { RealtimeProvider } from "@neon/realtime-react";
import type { LiveEventPayload, LiveEventType } from "@/lib/realtime/live-bus";

export type LiveStreamStatus = "connecting" | "live" | "reconnecting";

type Listener = (event: LiveEventPayload) => void;

interface LiveSyncBusContextValue {
  subscribe: (listener: Listener) => () => void;
  broadcast: (event: LiveEventPayload) => void;
  status: LiveStreamStatus;
}

const RealtimeEnabledContext = createContext<boolean>(false);
const LiveSyncBusContext = createContext<LiveSyncBusContextValue | null>(null);

export function useRealtimeEnabled(): boolean {
  return useContext(RealtimeEnabledContext);
}

export function useLiveStreamStatus(): LiveStreamStatus {
  const ctx = useContext(LiveSyncBusContext);
  return ctx?.status ?? "connecting";
}

export function useBroadcastLiveEvent(): (
  event: Omit<LiveEventPayload, "at">
) => void {
  const ctx = useContext(LiveSyncBusContext);
  return (event) => {
    ctx?.broadcast({ ...event, at: Date.now() });
  };
}

/**
 * Subscribes a view to real-time SSE events, same-browser BroadcastChannel updates,
 * tab focus/visibility returns, and a lightweight visible-tab safety interval.
 */
export function useLiveSync(
  onSync: (event?: LiveEventPayload) => void | Promise<void>,
  options?: {
    eventTypes?: LiveEventType[];
    documentId?: string;
    intervalMs?: number;
    enabled?: boolean;
  }
) {
  const ctx = useContext(LiveSyncBusContext);
  const onSyncRef = useRef(onSync);
  onSyncRef.current = onSync;

  const eventTypesKey = options?.eventTypes?.join(",") ?? "";
  const documentId = options?.documentId;
  const intervalMs = options?.intervalMs ?? 2500;
  const enabled = options?.enabled ?? true;

  useEffect(() => {
    if (!enabled) return;

    const allowedTypes = eventTypesKey
      ? new Set(eventTypesKey.split(",") as LiveEventType[])
      : null;

    const runSafe = (event?: LiveEventPayload) => {
      try {
        void Promise.resolve(onSyncRef.current(event)).catch(() => {});
      } catch {
        // Ignore synchronous errors from background sync callbacks
      }
    };

    const handleEvent = (event: LiveEventPayload) => {
      if (allowedTypes && !allowedTypes.has(event.type)) return;
      if (documentId && event.documentId && event.documentId !== documentId) {
        return;
      }
      runSafe(event);
    };

    const unsubscribe = ctx ? ctx.subscribe(handleEvent) : () => {};

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        runSafe();
      }
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    const timer =
      intervalMs > 0
        ? setInterval(() => {
            if (document.visibilityState === "visible") {
              runSafe();
            }
          }, intervalMs)
        : null;

    return () => {
      unsubscribe();
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      if (timer) clearInterval(timer);
    };
  }, [ctx, documentId, enabled, eventTypesKey, intervalMs]);
}

export function TrustVaultRealtimeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isDashboard = pathname?.startsWith("/dashboard") ?? false;

  const url = process.env.NEXT_PUBLIC_NEON_REALTIME_URL;
  const neonClient = useMemo(() => {
    if (!url) return null;
    return createRealtimeClient({ url });
  }, [url]);

  const listenersRef = useRef<Set<Listener>>(new Set());
  const channelRef = useRef<BroadcastChannel | null>(null);
  const [status, setStatus] = useState<LiveStreamStatus>("connecting");

  const dispatch = useMemo(
    () => (event: LiveEventPayload) => {
      for (const listener of listenersRef.current) {
        try {
          listener(event);
        } catch {
          // Isolate listener errors
        }
      }
    },
    []
  );

  useEffect(() => {
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel("trustvault-live");
      channelRef.current = channel;
      channel.onmessage = (msg: MessageEvent<LiveEventPayload>) => {
        if (msg.data?.type) {
          dispatch(msg.data);
        }
      };
      return () => {
        channel.close();
        channelRef.current = null;
      };
    }
    return undefined;
  }, [dispatch]);

  useEffect(() => {
    if (!isDashboard) {
      return undefined;
    }

    const es = new EventSource("/api/realtime/events", {
      withCredentials: true,
    });

    es.onopen = () => {
      setStatus("live");
    };

    es.addEventListener("sync", (msg: MessageEvent<string>) => {
      setStatus("live");
      try {
        const parsed = JSON.parse(msg.data) as LiveEventPayload;
        dispatch(parsed);
      } catch {
        // Ignore malformed event
      }
    });

    es.onerror = () => {
      setStatus("reconnecting");
    };

    return () => {
      es.close();
    };
  }, [dispatch, isDashboard]);

  const effectiveStatus: LiveStreamStatus = isDashboard ? status : "connecting";

  const busValue = useMemo<LiveSyncBusContextValue>(
    () => ({
      subscribe: (listener) => {
        listenersRef.current.add(listener);
        return () => {
          listenersRef.current.delete(listener);
        };
      },
      broadcast: (event) => {
        dispatch(event);
        try {
          channelRef.current?.postMessage(event);
        } catch {
          // Ignore BroadcastChannel errors
        }
      },
      status: effectiveStatus,
    }),
    [dispatch, effectiveStatus]
  );

  const inner = (
    <LiveSyncBusContext.Provider value={busValue}>
      {children}
    </LiveSyncBusContext.Provider>
  );

  if (!neonClient) {
    return (
      <RealtimeEnabledContext.Provider value={false}>
        {inner}
      </RealtimeEnabledContext.Provider>
    );
  }

  return (
    <RealtimeEnabledContext.Provider value={true}>
      <RealtimeProvider client={neonClient}>{inner}</RealtimeProvider>
    </RealtimeEnabledContext.Provider>
  );
}
