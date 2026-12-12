import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/current-user";
import { handleRouteError } from "@/lib/http/respond";
import {
  subscribeLiveEvents,
  type LiveEventPayload,
} from "@/lib/realtime/live-bus";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Rotate SSE connections cleanly well before Vercel runtime limits (60s / 300s).
const STREAM_MAX_AGE_MS = 45_000;
const HEARTBEAT_INTERVAL_MS = 20_000;

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const encoder = new TextEncoder();
    const subscriberId = crypto.randomUUID();

    let cleanup: (() => void) | null = null;

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        let closed = false;
        let heartbeat: ReturnType<typeof setInterval> | null = null;
        let maxAgeTimer: ReturnType<typeof setTimeout> | null = null;
        let unsubscribe = () => {};

        const closeStream = () => {
          if (closed) return;
          closed = true;
          if (heartbeat) clearInterval(heartbeat);
          if (maxAgeTimer) clearTimeout(maxAgeTimer);
          unsubscribe();
          try {
            controller.close();
          } catch {
            // Stream already closed
          }
        };

        const safeEnqueue = (chunk: string) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(chunk));
          } catch {
            closeStream();
          }
        };

        const sendEvent = (event: LiveEventPayload) => {
          safeEnqueue(`event: sync\ndata: ${JSON.stringify(event)}\n\n`);
        };

        cleanup = closeStream;

        if (req.signal.aborted) {
          closeStream();
          return;
        }

        unsubscribe = subscribeLiveEvents({
          id: subscriberId,
          userId: user.id,
          role: user.role,
          send: sendEvent,
        });

        safeEnqueue("retry: 2000\n: connected\n\n");

        heartbeat = setInterval(() => {
          safeEnqueue(": keepalive\n\n");
        }, HEARTBEAT_INTERVAL_MS);

        maxAgeTimer = setTimeout(() => {
          safeEnqueue("event: rotate\ndata: {}\n\n");
          closeStream();
        }, STREAM_MAX_AGE_MS);

        req.signal.addEventListener("abort", closeStream, { once: true });
      },
      cancel() {
        cleanup?.();
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
