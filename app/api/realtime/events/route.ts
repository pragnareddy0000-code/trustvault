import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/current-user";
import { handleRouteError } from "@/lib/http/respond";
import {
  subscribeLiveEvents,
  type LiveEventPayload,
} from "@/lib/realtime/live-bus";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const encoder = new TextEncoder();
    const subscriberId = crypto.randomUUID();

    let cleanup: (() => void) | null = null;

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        let closed = false;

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

        const unsubscribe = subscribeLiveEvents({
          id: subscriberId,
          userId: user.id,
          role: user.role,
          send: sendEvent,
        });

        safeEnqueue(": connected\n\n");

        const heartbeat = setInterval(() => {
          safeEnqueue(": keepalive\n\n");
        }, 20_000);

        const closeStream = () => {
          if (closed) return;
          closed = true;
          clearInterval(heartbeat);
          unsubscribe();
          try {
            controller.close();
          } catch {
            // Stream already closed
          }
        };

        cleanup = closeStream;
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
