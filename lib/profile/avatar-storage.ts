"use client";

import { useSyncExternalStore } from "react";

const STORAGE_PREFIX = "trustvault:avatar:v1:";
const AVATAR_EVENT = "trustvault:avatar-updated";
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
export const ALLOWED_AVATAR_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function getStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

export function readUserAvatar(userId: string | null | undefined): string | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const val = window.localStorage.getItem(getStorageKey(userId));
    if (val && val.startsWith("data:image/")) {
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

export function removeUserAvatar(userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.removeItem(getStorageKey(userId));
    window.dispatchEvent(
      new CustomEvent(AVATAR_EVENT, { detail: { userId } })
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode image file."));
    img.src = src;
  });
}

/**
 * Validates type (JPG, PNG, WebP), size (<= 5 MB), and image decodability,
 * crops/resizes to a centered 256x256 square, and saves in browser storage
 * strictly scoped to the authenticated user's stable ID.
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
    const dataUrl = canvas.toDataURL(outputType, 0.9);

    try {
      window.localStorage.setItem(getStorageKey(userId), dataUrl);
    } catch {
      throw new Error(
        "Could not save photo in browser storage. Check available storage space."
      );
    }

    window.dispatchEvent(
      new CustomEvent(AVATAR_EVENT, { detail: { userId } })
    );
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function useUserAvatar(userId: string | null | undefined): string | null {
  return useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === "undefined") return () => {};
      const handleCustom = (ev: Event) => {
        const custom = ev as CustomEvent<{ userId?: string }>;
        if (!userId || !custom.detail?.userId || custom.detail.userId === userId) {
          onStoreChange();
        }
      };
      const handleStorage = (ev: StorageEvent) => {
        if (!userId || ev.key === getStorageKey(userId) || ev.key === null) {
          onStoreChange();
        }
      };
      window.addEventListener(AVATAR_EVENT, handleCustom);
      window.addEventListener("storage", handleStorage);
      return () => {
        window.removeEventListener(AVATAR_EVENT, handleCustom);
        window.removeEventListener("storage", handleStorage);
      };
    },
    () => readUserAvatar(userId),
    () => null
  );
}
