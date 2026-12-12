"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  useBroadcastLiveEvent,
  useLiveSync,
} from "@/components/RealtimeProvider";
import type { ShareItem } from "@/components/SharePanel";

export interface DocumentDetail {
  id: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  ownerId: string;
  ownerEmail: string;
  createdAt: string;
}

function resolveDocumentLoadError(
  status: number,
  bodyError: { code?: string; message?: string } | undefined,
  wasOpen: boolean,
  hadExpiry: boolean
): { code: string | null; message: string } {
  if (status === 404 && wasOpen && hadExpiry) {
    return { code: "SHARE_EXPIRED", message: "This share has expired" };
  }
  return {
    code: bodyError?.code ?? null,
    message: bodyError?.message || "Document not found",
  };
}

export function useDocumentDetail(documentId: string) {
  const router = useRouter();
  const broadcast = useBroadcastLiveEvent();

  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [permission, setPermission] = useState<string>("none");
  const [shareExpiresAt, setShareExpiresAt] = useState<string | null>(null);
  const [hasStoredObject, setHasStoredObject] = useState<boolean>(true);
  const [shares, setShares] = useState<ShareItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const wasOpenRef = useRef(false);
  const shareExpiresAtRef = useRef<string | null>(null);

  const loadDocument = useCallback(async () => {
    try {
      const res = await fetch(`/api/documents/${documentId}`, {
        cache: "no-store",
      });
      const body = await res.json();
      if (!res.ok) {
        setDoc(null);
        const resolved = resolveDocumentLoadError(
          res.status,
          body?.error,
          wasOpenRef.current,
          Boolean(shareExpiresAtRef.current)
        );
        setErrorCode(resolved.code);
        setError(resolved.message);
        return;
      }

      wasOpenRef.current = true;
      shareExpiresAtRef.current = body.shareExpiresAt ?? null;
      setError(null);
      setErrorCode(null);
      setDoc(body.document);
      setPermission(body.permission);
      setShareExpiresAt(body.shareExpiresAt ?? null);
      setHasStoredObject(body.hasStoredObject !== false);

      if (body.permission === "owner" || body.permission === "admin") {
        const sharesRes = await fetch(`/api/documents/${documentId}/shares`, {
          cache: "no-store",
        });
        if (sharesRes.ok) {
          const sharesData = await sharesRes.json();
          setShares(sharesData.shares ?? []);
        }
      }
    } catch {
      setError("Failed to load document");
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  const closeViewOnce = useCallback(() => {
    setDoc(null);
    setErrorCode("VIEW_ONCE_CONSUMED");
    setError(
      "Access denied. You have already viewed this file and the file is closed."
    );
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void loadDocument();
    });
    return () => {
      cancelled = true;
    };
  }, [loadDocument]);

  useEffect(() => {
    if (!shareExpiresAt) return;
    const delay = new Date(shareExpiresAt).getTime() - Date.now();
    const waitMs = delay <= 0 ? 0 : delay + 100;
    if (waitMs > 2_147_483_647) return;
    const timer = setTimeout(() => {
      void loadDocument();
    }, waitMs);
    return () => clearTimeout(timer);
  }, [loadDocument, shareExpiresAt]);

  const isActiveViewOnce = doc !== null && permission === "view_once";

  useLiveSync(
    (event) => {
      const isViewOnceBroadcast =
        event?.type === "share:revoked" &&
        event.reason === "view_once_consumed";
      if (isActiveViewOnce && (isViewOnceBroadcast || !event)) {
        return;
      }
      void loadDocument();
    },
    {
      documentId,
      eventTypes: [
        "share:created",
        "share:updated",
        "share:revoked",
        "document:deleted",
      ],
      intervalMs: isActiveViewOnce ? 0 : 2500,
    }
  );

  useEffect(() => {
    function handlePageHide() {
      if (permission === "view_once") closeViewOnce();
    }
    function handlePageShow(event: PageTransitionEvent) {
      if (!event.persisted) return;
      if (permission === "view_once") closeViewOnce();
      void loadDocument();
    }

    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [closeViewOnce, loadDocument, permission]);

  async function handleDelete() {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/documents/${documentId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const body = await res.json();
        setDeleteError(body?.error?.message || "Delete failed");
        return;
      }
      broadcast({
        type: "document:deleted",
        documentId,
        reason: "document_deleted",
      });
      setDeleteDialogOpen(false);
      router.push("/dashboard/my-documents");
    } catch {
      setDeleteError("Network error while deleting document.");
    } finally {
      setDeleting(false);
    }
  }

  return {
    doc,
    permission,
    shareExpiresAt,
    hasStoredObject,
    shares,
    error,
    errorCode,
    loading,
    deleting,
    deleteDialogOpen,
    setDeleteDialogOpen,
    deleteError,
    setDeleteError,
    loadDocument,
    closeViewOnce,
    handleDelete,
  };
}
