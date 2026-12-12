import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthenticatedUser } from "@/lib/auth/current-user";
import { UnauthorizedError } from "@/lib/authz/errors";
import {
  publishLiveEvent,
  subscribeLiveEvents,
  type LiveEventPayload,
} from "@/lib/realtime/live-bus";

const authState: { user: AuthenticatedUser | null } = {
  user: null,
};

vi.mock("@/lib/auth/current-user", () => ({
  requireUser: vi.fn(async () => {
    if (!authState.user) {
      throw new UnauthorizedError();
    }
    return authState.user;
  }),
}));

import { GET as getLiveEvents } from "@/app/api/realtime/events/route";

describe("Live event bus & SSE endpoint", () => {
  beforeEach(() => {
    authState.user = null;
  });

  it("delivers share events strictly to target users (and admins when requested)", () => {
    const ownerEvents: LiveEventPayload[] = [];
    const recipientEvents: LiveEventPayload[] = [];
    const bystanderEvents: LiveEventPayload[] = [];
    const adminEvents: LiveEventPayload[] = [];

    const unsubOwner = subscribeLiveEvents({
      id: "sub-owner",
      userId: "owner-1",
      role: "user",
      send: (e) => ownerEvents.push(e),
    });
    const unsubRecipient = subscribeLiveEvents({
      id: "sub-recipient",
      userId: "user-2",
      role: "user",
      send: (e) => recipientEvents.push(e),
    });
    const unsubBystander = subscribeLiveEvents({
      id: "sub-bystander",
      userId: "user-3",
      role: "user",
      send: (e) => bystanderEvents.push(e),
    });
    const unsubAdmin = subscribeLiveEvents({
      id: "sub-admin",
      userId: "admin-1",
      role: "admin",
      send: (e) => adminEvents.push(e),
    });

    try {
      publishLiveEvent({
        targetUserIds: ["owner-1", "user-2"],
        includeAdmins: true,
        type: "share:created",
        documentId: "doc-1",
        shareId: "share-1",
      });

      expect(ownerEvents).toHaveLength(1);
      expect(recipientEvents).toHaveLength(1);
      expect(adminEvents).toHaveLength(1);
      expect(bystanderEvents).toHaveLength(0);
      expect(recipientEvents[0].type).toBe("share:created");
      expect(recipientEvents[0].documentId).toBe("doc-1");
    } finally {
      unsubOwner();
      unsubRecipient();
      unsubBystander();
      unsubAdmin();
    }
  });

  it("rejects unauthenticated SSE connections with 401", async () => {
    const req = new NextRequest("http://localhost:3000/api/realtime/events");
    const res = await getLiveEvents(req);
    expect(res.status).toBe(401);
  });

  it("streams live sync events over SSE to authenticated target users", async () => {
    authState.user = {
      id: "recipient-99",
      email: "recipient@example.com",
      name: "Recipient",
      role: "user",
      sessionId: null,
    };

    const controller = new AbortController();
    const req = new NextRequest("http://localhost:3000/api/realtime/events", {
      signal: controller.signal,
    });
    const res = await getLiveEvents(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();

    // Read initial ": connected" comment
    const first = await reader.read();
    expect(decoder.decode(first.value)).toContain(": connected");

    // Trigger share event for recipient-99
    publishLiveEvent({
      targetUserIds: ["recipient-99"],
      type: "share:created",
      documentId: "doc-99",
      shareId: "share-99",
    });

    const second = await reader.read();
    const text = decoder.decode(second.value);
    expect(text).toContain("event: sync");
    expect(text).toContain('"type":"share:created"');
    expect(text).toContain('"documentId":"doc-99"');

    controller.abort();
    await reader.cancel().catch(() => {});
  });

  it("emits a rotate event and closes the SSE stream cleanly in 45s (before Vercel 60s/300s limits)", async () => {
    vi.useFakeTimers();
    try {
      authState.user = {
        id: "rotate-user-1",
        email: "rotate@example.com",
        name: "Rotate User",
        role: "user",
        sessionId: null,
      };

      const controller = new AbortController();
      const req = new NextRequest("http://localhost:3000/api/realtime/events", {
        signal: controller.signal,
      });
      const res = await getLiveEvents(req);
      expect(res.status).toBe(200);

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();

      const first = await reader.read();
      expect(decoder.decode(first.value)).toContain(": connected");

      await vi.advanceTimersByTimeAsync(45_000);

      let collected = "";
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        collected += decoder.decode(chunk.value);
      }

      expect(collected).toContain("event: rotate");
    } finally {
      vi.useRealTimers();
    }
  });
});
