"use client";

import { useSyncExternalStore } from "react";

const LEGACY_STORAGE_PREFIX = "trustvault:avatar:v1:";
const AVATAR_EVENT = "trustvault:avatar-updated";
const AVATAR_CHANNEL_NAME = "trustvault-avatar";
const MAX_AVATAR_DECODED_BYTES = 512 * 1024;
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
export const ALLOWED_AVATAR_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const avatarStore = new Map<string, string | null>();
let broadcastChannel: BroadcastChannel | null = null;

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return null;
  }
  if (!broadcastChannel) {
    broadcastChannel = new BroadcastChannel(AVATAR_CHANNEL_NAME);
    broadcastChannel.onmessage = (
      ev: MessageEvent<{ userId?: string; avatarUrl?: string | null }>
    ) => {
      const uid = ev.data?.userId;
      if (!uid) return;
      avatarStore.set(uid, ev.data?.avatarUrl ?? null);
      window.dispatchEvent(
        new CustomEvent(AVATAR_EVENT, { detail: { userId: uid } })
      );
    };
  }
  return broadcastChannel;
}

function clearLegacyBrowserCache(userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.removeItem(`${LEGACY_STORAGE_PREFIX}${userId}`);
  } catch {
    // Ignore storage access restrictions
  }
}

function setStoreAndNotify(
  userId: string,
  avatarUrl: string | null,
  broadcast = true
): void {
  avatarStore.set(userId, avatarUrl);
  clearLegacyBrowserCache(userId);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(AVATAR_EVENT, { detail: { userId } })
    );
    if (broadcast) {
      try {
        getBroadcastChannel()?.postMessage({ userId, avatarUrl });
      } catch {
        // Ignore BroadcastChannel errors
      }
    }
  }
}

/**
 * Seeds the reactive client store from server-fetched database state so every
 * avatar across the app stays consistent across browsers and sessions.
 */
export function seedUserAvatar(
  userId: string | null | undefined,
  avatarUrl: string | null | undefined
): void {
  if (!userId) return;
  const normalized =
    avatarUrl && avatarUrl.startsWith("data:image/") ? avatarUrl : null;
  clearLegacyBrowserCache(userId);
  if (avatarStore.get(userId) !== normalized) {
    avatarStore.set(userId, normalized);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(AVATAR_EVENT, { detail: { userId } })
      );
    }
  }
}

export function readUserAvatar(
  userId: string | null | undefined,
  initialSrc?: string | null
): string | null {
  if (!userId) return null;
  if (avatarStore.has(userId)) {
    return avatarStore.get(userId) ?? null;
  }
  return initialSrc && initialSrc.startsWith("data:image/") ? initialSrc : null;
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  return Math.floor((b64.length * 3) / 4);
}

function encodeCanvasWithinLimit(
  canvas: HTMLCanvasElement,
  preferredMime: "image/png" | "image/jpeg"
): string {
  const candidates: Array<{ mime: "image/png" | "image/jpeg"; quality?: number }> =
    preferredMime === "image/png"
      ? [
          { mime: "image/png" },
          { mime: "image/jpeg", quality: 0.9 },
          { mime: "image/jpeg", quality: 0.78 },
        ]
      : [
          { mime: "image/jpeg", quality: 0.9 },
          { mime: "image/jpeg", quality: 0.78 },
          { mime: "image/jpeg", quality: 0.65 },
        ];

  for (const candidate of candidates) {
    const out = canvas.toDataURL(candidate.mime, candidate.quality);
    if (estimateBase64Bytes(out) <= MAX_AVATAR_DECODED_BYTES) {
      return out;
    }
  }
  return canvas.toDataURL("image/jpeg", 0.6);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode image file."));
    img.src = src;
  });
}

async function extractApiError(
  res: Response,
  fallback: string
): Promise<string> {
  try {
    const data = (await res.json()) as {
      error?: string | { message?: string };
      message?: string;
    };
    if (typeof data?.error === "string") return data.error;
    if (typeof data?.error?.message === "string") return data.error.message;
    if (typeof data?.message === "string") return data.message;
  } catch {
    // Ignore non-JSON errors
  }
  return fallback;
}

/**
 * Validates type (JPG, PNG, WebP), size (<= 5 MB), and image decodability,
 * crops/resizes to a centered 256x256 square, and saves in Postgres via
 * PUT /api/me/avatar so the photo appears in every browser and session.
 */
export async function validateAndSaveUserAvatar(
  userId: string,
  file: File
): Promise<string> {
  if (!userId) {
    throw new Error("Authenticated user ID is required to save profile photo.");
  }

  const normalizedType = file.type.toLowerCase();
  if (!ALLOWED_AVATAR_TYPES.has(normalizedType)) {
    throw new Error("Please upload a JPG, PNG, or WebP image.");
  }

  if (file.size === 0) {
    throw new Error("Selected image file is empty.");
  }

  if (file.size > MAX_AVATAR_BYTES) {
    throw new Error("Profile photo must be 5 MB or smaller.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    if (!img.naturalWidth || !img.naturalHeight) {
      throw new Error("Invalid or corrupted image file.");
    }

    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas image processing is unavailable in this browser.");
    }

    const srcMin = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = Math.floor((img.naturalWidth - srcMin) / 2);
    const sy = Math.floor((img.naturalHeight - srcMin) / 2);

    ctx.drawImage(img, sx, sy, srcMin, srcMin, 0, 0, size, size);

    const outputType =
      normalizedType === "image/png" ? "image/png" : "image/jpeg";
    const dataUrl = encodeCanvasWithinLimit(canvas, outputType);

    const res = await fetch("/api/me/avatar", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ avatarDataUrl: dataUrl }),
    });

    if (!res.ok) {
      throw new Error(
        await extractApiError(res, "Could not save profile photo to database.")
      );
    }

    const json = (await res.json()) as { avatarUrl?: string | null };
    const savedUrl = json.avatarUrl ?? dataUrl;
    setStoreAndNotify(userId, savedUrl);
    return savedUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function removeUserAvatar(userId: string): Promise<void> {
  if (!userId) return;
  const res = await fetch("/api/me/avatar", {
    method: "DELETE",
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Could not remove profile photo.")
    );
  }
  setStoreAndNotify(userId, null);
}

export function useUserAvatar(
  userId: string | null | undefined,
  initialSrc?: string | null
): string | null {
  return useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === "undefined") return () => {};
      getBroadcastChannel();
      const handleCustom = (ev: Event) => {
        const custom = ev as CustomEvent<{ userId?: string }>;
        if (!userId || !custom.detail?.userId || custom.detail.userId === userId) {
          onStoreChange();
        }
      };
      window.addEventListener(AVATAR_EVENT, handleCustom);
      return () => {
        window.removeEventListener(AVATAR_EVENT, handleCustom);
      };
    },
    () => readUserAvatar(userId, initialSrc),
    () =>
      initialSrc && initialSrc.startsWith("data:image/") ? initialSrc : null
  );
}
