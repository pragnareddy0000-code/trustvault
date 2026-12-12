import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockPoolQuery,
  seenSessionIds,
  recordedAudits,
  profileRows,
} = vi.hoisted(() => ({
  mockPoolQuery: vi.fn(),
  seenSessionIds: new Set<string>(),
  recordedAudits: [] as Array<{ action: string; metadata: Record<string, unknown> }>,
  profileRows: new Map<string, { id: string; email: string; name: string | null; role: string }>(),
}));

vi.mock("@/db/client", () => ({
  getPool: () => ({
    query: mockPoolQuery,
  }),
  db: {},
  withTransaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => {
    const tx = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => {
              const existing = profileRows.get("user-1");
              return existing ? [existing] : [];
            },
          }),
        }),
      }),
      insert: (table: unknown) => {
        const isSessionSeen =
          typeof table === "object" &&
          table !== null &&
          "sessionId" in (table as Record<string, unknown>);
        if (isSessionSeen) {
          return {
            values: (vals: { sessionId: string }) => ({
              onConflictDoNothing: () => ({
                returning: async () => {
                  if (seenSessionIds.has(vals.sessionId)) return [];
                  seenSessionIds.add(vals.sessionId);
                  return [{ sessionId: vals.sessionId }];
                },
              }),
            }),
          };
        }
        return {
          values: (vals: {
            id: string;
            email: string;
            name: string | null;
            role: string;
          }) => ({
            onConflictDoUpdate: async () => {
              profileRows.set(vals.id, vals);
            },
          }),
        };
      },
    };
    return fn(tx);
  }),
}));

vi.mock("@/lib/audit/record", () => ({
  recordAudit: vi.fn(async (_tx: unknown, entry: { action: string; metadata: Record<string, unknown> }) => {
    recordedAudits.push({ action: entry.action, metadata: entry.metadata });
  }),
}));

vi.mock("@/lib/auth/server", () => ({
  auth: {},
}));

import {
  resolveSessionIdByToken,
  syncProfileAndAuditLogin,
} from "@/lib/auth/current-user";

describe("Login audit deduplication across token and session UUID", () => {
  const SESSION_UUID = "2d78bc76-1783-4642-b87c-f06f9837e8c0";
  const SESSION_TOKEN = "x2RarZT4pNcbYZa3QCz5TeRTZdyoFPf8";

  beforeEach(() => {
    vi.clearAllMocks();
    seenSessionIds.clear();
    recordedAudits.length = 0;
    profileRows.clear();
  });

  it("returns UUIDs directly and resolves opaque session tokens via neon_auth.session", async () => {
    expect(await resolveSessionIdByToken(SESSION_UUID)).toBe(SESSION_UUID);
    expect(mockPoolQuery).not.toHaveBeenCalled();

    mockPoolQuery.mockResolvedValueOnce({ rows: [{ id: SESSION_UUID }] });
    expect(await resolveSessionIdByToken(SESSION_TOKEN)).toBe(SESSION_UUID);
    expect(mockPoolQuery).toHaveBeenCalledTimes(1);
  });

  it("writes only ONE login audit entry when signup/signin passes a token and dashboard checks UUID", async () => {
    mockPoolQuery.mockResolvedValue({ rows: [{ id: SESSION_UUID }] });

    await syncProfileAndAuditLogin({
      id: "user-1",
      email: "user1@example.com",
      name: "User One",
      sessionId: SESSION_TOKEN,
      source: "server_action_signup",
    });

    await syncProfileAndAuditLogin({
      id: "user-1",
      email: "user1@example.com",
      name: "User One",
      sessionId: SESSION_UUID,
      source: "session_seen",
    });

    expect(Array.from(seenSessionIds)).toEqual([SESSION_UUID]);
    expect(recordedAudits).toHaveLength(1);
    expect(recordedAudits[0]).toEqual({
      action: "login",
      metadata: {
        sessionId: SESSION_UUID,
        source: "server_action_signup",
      },
    });
  });
});
