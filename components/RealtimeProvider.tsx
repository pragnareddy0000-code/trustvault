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
  useEffect(() => {
    onSyncRef.current = onSync;
  }, [onSync]);

  const eventTypesKey = options?.eventTypes?.join(",") ?? "";
  const documentId = options?.documentId;
  const requestedIntervalMs = options?.intervalMs;
  const effectiveIntervalMs =
    requestedIntervalMs !== undefined
      ? requestedIntervalMs
      : ctx?.status === "live"
        ? 25_000
        : 2_500;
  const enabled = options?.enabled ?? true;

  useEffect(() => {
    if (!enabled) return;

    const allowedTypes = eventTypesKey
      ? new Set(eventTypesKey.split(",") as LiveEventType[])
      : null;

    let lastSyncAt = Date.now();

    const runSafe = (event?: LiveEventPayload) => {
      lastSyncAt = Date.now();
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
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastSyncAt > 1_500
      ) {
        runSafe();
      }
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    const timer =
      effectiveIntervalMs > 0
        ? setInterval(() => {
            if (
              document.visibilityState === "visible" &&
              Date.now() - lastSyncAt >= effectiveIntervalMs - 250
            ) {
              runSafe();
            }
          }, effectiveIntervalMs)
        : null;

    return () => {
      unsubscribe();
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      if (timer) clearInterval(timer);
    };
  }, [ctx, documentId, effectiveIntervalMs, enabled, eventTypesKey]);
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

    let disposed = false;
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const closeActiveSource = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      const active = es;
      es = null;
      active?.close();
    };

    const connect = () => {
      if (disposed) return;
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }

      closeActiveSource();

      const source = new EventSource("/api/realtime/events", {
        withCredentials: true,
      });
      es = source;

      source.onopen = () => {
        if (!disposed && es === source) {
          setStatus("live");
        }
      };

      source.addEventListener("sync", (msg: MessageEvent<string>) => {
        if (disposed || es !== source) return;
        setStatus("live");
        try {
          const parsed = JSON.parse(msg.data) as LiveEventPayload;
          dispatch(parsed);
        } catch {
          // Ignore malformed event
        }
      });

      source.addEventListener("rotate", () => {
        if (disposed || es !== source) return;
        es = null;
        source.close();
        if (reconnectTimer) clearTimeout(reconnectTimer);
        if (
          typeof document === "undefined" ||
          document.visibilityState === "visible"
        ) {
          reconnectTimer = setTimeout(connect, 250);
        }
      });

      source.onerror = () => {
        if (!disposed && es === source) {
          setStatus("reconnecting");
        }
      };
    };

    const handleVisibilityChange = () => {
      if (disposed) return;
      if (document.visibilityState === "hidden") {
        closeActiveSource();
      } else if (!es) {
        connect();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    connect();

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      closeActiveSource();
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
