import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestError, UnauthorizedError } from "@/lib/authz/errors";
import type { AuthenticatedUser } from "@/lib/auth/current-user";
import { validateAndNormalizeAvatarDataUrl } from "@/lib/profile/avatar-validation";

const { authState, avatarColumnByUserId } = vi.hoisted(() => ({
  authState: { user: null as AuthenticatedUser | null },
  avatarColumnByUserId: new Map<string, string | null>(),
}));

vi.mock("@/lib/auth/current-user", () => ({
  requireUser: vi.fn(async () => {
    if (!authState.user) {
      throw new UnauthorizedError("Authentication required");
    }
    return {
      ...authState.user,
      avatarUrl: avatarColumnByUserId.get(authState.user.id) ?? null,
    };
  }),
}));

vi.mock("@/db/client", () => ({
  withTransaction: vi.fn(),
  db: {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            const uid = authState.user?.id;
            if (!uid || !avatarColumnByUserId.has(uid)) return [];
            return [{ avatarDataUrl: avatarColumnByUserId.get(uid) ?? null }];
          },
        }),
      }),
    }),
    update: () => ({
      set: (values: { avatarDataUrl?: string | null }) => ({
        where: () => {
          const uid = authState.user?.id;
          const nextVal = values.avatarDataUrl ?? null;
          const hasProfile = uid ? avatarColumnByUserId.has(uid) : false;
          if (uid && hasProfile) {
            avatarColumnByUserId.set(uid, nextVal);
          }
          return {
            returning: async () =>
              hasProfile ? [{ avatarDataUrl: nextVal }] : [],
          };
        },
      }),
    }),
  },
}));

import {
  DELETE as deleteAvatar,
  GET as getAvatar,
  PUT as putAvatar,
} from "@/app/api/me/avatar/route";

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const VALID_PNG_DATA_URL = `data:image/png;base64,${VALID_PNG_BYTES.toString("base64")}`;

const VALID_JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const VALID_JPEG_DATA_URL = `data:image/jpeg;base64,${VALID_JPEG_BYTES.toString("base64")}`;

describe("Database-persisted profile avatar validation and routes", () => {
  beforeEach(() => {
    authState.user = null;
    avatarColumnByUserId.clear();
  });

  it("accepts genuine PNG/JPEG/WebP data URLs and rejects SVG, URLs, or spoofed magic bytes", () => {
    expect(validateAndNormalizeAvatarDataUrl(VALID_PNG_DATA_URL)).toBe(
      VALID_PNG_DATA_URL
    );
    expect(validateAndNormalizeAvatarDataUrl(VALID_JPEG_DATA_URL)).toBe(
      VALID_JPEG_DATA_URL
    );

    const webpBytes = Buffer.from("RIFF\x00\x00\x00\x00WEBPVP8 ", "latin1");
    const webpUrl = `data:image/webp;base64,${webpBytes.toString("base64")}`;
    expect(validateAndNormalizeAvatarDataUrl(webpUrl)).toBe(webpUrl);

    expect(() =>
      validateAndNormalizeAvatarDataUrl(
        "data:image/svg+xml;base64,PHN2Zy8+"
      )
    ).toThrow(BadRequestError);

    expect(() =>
      validateAndNormalizeAvatarDataUrl("https://evil.example/avatar.png")
    ).toThrow(BadRequestError);

    // Spoofed JPEG label with PNG magic bytes
    expect(() =>
      validateAndNormalizeAvatarDataUrl(
        `data:image/jpeg;base64,${VALID_PNG_BYTES.toString("base64")}`
      )
    ).toThrow(BadRequestError);

    // Oversized (> 512 KB)
    const oversized = Buffer.alloc(513 * 1024, 0xff);
    oversized[0] = 0xff;
    oversized[1] = 0xd8;
    oversized[2] = 0xff;
    expect(() =>
      validateAndNormalizeAvatarDataUrl(
        `data:image/jpeg;base64,${oversized.toString("base64")}`
      )
    ).toThrow(BadRequestError);
  });

  it("rejects unauthenticated access to /api/me/avatar with 401", async () => {
    const getRes = await getAvatar();
    expect(getRes.status).toBe(401);

    const putRes = await putAvatar(
      new NextRequest("http://localhost:3000/api/me/avatar", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatarDataUrl: VALID_PNG_DATA_URL }),
      })
    );
    expect(putRes.status).toBe(401);
  });

  it("saves avatar in the database for the session user only, returns it across logins/browsers, and deletes cleanly", async () => {
    avatarColumnByUserId.set("user-1", null);
    avatarColumnByUserId.set("user-2", null);

    authState.user = {
      id: "user-1",
      email: "user1@example.com",
      name: "User One",
      role: "user",
      sessionId: "sess-browser-a",
    };

    const putRes = await putAvatar(
      new NextRequest("http://localhost:3000/api/me/avatar", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: "user-2", // Must be ignored
          avatarDataUrl: VALID_PNG_DATA_URL,
        }),
      })
    );
    expect(putRes.status).toBe(200);
    const putJson = (await putRes.json()) as { avatarUrl: string };
    expect(putJson.avatarUrl).toBe(VALID_PNG_DATA_URL);
    expect(avatarColumnByUserId.get("user-1")).toBe(VALID_PNG_DATA_URL);
    expect(avatarColumnByUserId.get("user-2")).toBeNull();

    // Simulate logging in on a different browser / session
    authState.user = {
      id: "user-1",
      email: "user1@example.com",
      name: "User One",
      role: "user",
      sessionId: "sess-browser-b",
    };

    const getRes = await getAvatar();
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get("cache-control")).toContain("no-store");
    const getJson = (await getRes.json()) as { avatarUrl: string | null };
    expect(getJson.avatarUrl).toBe(VALID_PNG_DATA_URL);

    // Delete avatar and confirm cleared across sessions
    const delRes = await deleteAvatar();
    expect(delRes.status).toBe(200);
    const getAfterDel = await getAvatar();
    const afterJson = (await getAfterDel.json()) as {
      avatarUrl: string | null;
    };
    expect(afterJson.avatarUrl).toBeNull();
  });
});
