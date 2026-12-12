export type LiveEventType =
  | "document:created"
  | "document:updated"
  | "document:deleted"
  | "folder:created"
  | "folder:updated"
  | "folder:deleted"
  | "share:created"
  | "share:updated"
  | "share:revoked"
  | "audit:created";

export interface LiveEventPayload {
  type: LiveEventType;
  documentId?: string;
  shareId?: string;
  reason?: "view_once_consumed" | "owner_revoked" | "document_deleted";
  at: number;
}

export interface LiveSubscriber {
  id: string;
  userId: string;
  role: "user" | "admin";
  send: (event: LiveEventPayload) => void;
}

const globalForLiveBus = globalThis as unknown as {
  trustvaultLiveSubscribers?: Map<string, LiveSubscriber>;
};

function getSubscriberMap(): Map<string, LiveSubscriber> {
  if (!globalForLiveBus.trustvaultLiveSubscribers) {
    globalForLiveBus.trustvaultLiveSubscribers = new Map();
  }
  return globalForLiveBus.trustvaultLiveSubscribers;
}

export function subscribeLiveEvents(subscriber: LiveSubscriber): () => void {
  const map = getSubscriberMap();
  map.set(subscriber.id, subscriber);
  return () => {
    map.delete(subscriber.id);
  };
}

/**
 * Broadcasts a minimal invalidation signal strictly to authorized target users
 * (plus admins when `includeAdmins` is true). Never includes file contents or
 * sensitive metadata in the SSE payload; clients re-fetch authorized endpoints.
 */
export function publishLiveEvent(options: {
  targetUserIds: string[];
  includeAdmins?: boolean;
  type: LiveEventType;
  documentId?: string;
  shareId?: string;
  reason?: "view_once_consumed" | "owner_revoked" | "document_deleted";
}): void {
  const map = getSubscriberMap();
  if (map.size === 0) return;

  const targets = new Set(options.targetUserIds.filter(Boolean));
  const payload: LiveEventPayload = {
    type: options.type,
    documentId: options.documentId,
    shareId: options.shareId,
    reason: options.reason,
    at: Date.now(),
  };

  for (const sub of map.values()) {
    if (
      targets.has(sub.userId) ||
      (options.includeAdmins && sub.role === "admin")
    ) {
      try {
        sub.send(payload);
      } catch {
        map.delete(sub.id);
      }
    }
  }
}
