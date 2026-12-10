"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { LiveBadge } from "@/components/LiveBadge";
import {
  useBroadcastLiveEvent,
  useLiveSync,
} from "@/components/RealtimeProvider";
import { SharePanel, type ShareItem } from "@/components/SharePanel";
import { formatFileTypeLabel } from "@/lib/upload/file-type-label";

const PreviewPane = dynamic(
  () => import("@/components/preview/PreviewPane"),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950 p-6">
        <div className="h-6 w-1/3 animate-pulse rounded bg-slate-800" />
        <div className="h-[480px] w-full animate-pulse rounded-lg bg-slate-900" />
      </div>
    ),
  }
);

interface DocumentDetail {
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

const NATIVE_VIEW_LINK_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/json",
]);

export default function DocumentDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const documentId = params.id;

  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [permission, setPermission] = useState<string>("none");
  const [shareExpiresAt, setShareExpiresAt] = useState<string | null>(null);
  const [hasStoredObject, setHasStoredObject] = useState<boolean>(true);
  const [shares, setShares] = useState<ShareItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const wasOpenRef = useRef(false);
  const shareExpiresAtRef = useRef<string | null>(null);
  const broadcast = useBroadcastLiveEvent();

  const isOwnerOrAdmin = permission === "owner" || permission === "admin";
  const canDownload =
    permission === "download" ||
    permission === "owner" ||
    permission === "admin";

  const loadDocument = useCallback(async () => {
    try {
      const res = await fetch(`/api/documents/${documentId}`, {
        cache: "no-store",
      });
      const body = await res.json();
      if (!res.ok) {
        setDoc(null);
        if (res.status === 404 && wasOpenRef.current && shareExpiresAtRef.current) {
          setErrorCode("SHARE_EXPIRED");
          setError("This share has expired");
        } else {
          setErrorCode(body?.error?.code ?? null);
          setError(body?.error?.message || "Document not found");
        }
        setLoading(false);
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

  useEffect(() => {
    loadDocument();
  }, [loadDocument]);

  useEffect(() => {
    if (!shareExpiresAt) return;
    const delay = new Date(shareExpiresAt).getTime() - Date.now();
    if (delay <= 0) {
      void loadDocument();
      return;
    }
    if (delay > 2_147_483_647) return;
    const timer = setTimeout(() => {
      void loadDocument();
    }, delay + 100);
    return () => clearTimeout(timer);
  }, [loadDocument, shareExpiresAt]);

  const closeViewOnce = useCallback(() => {
    setDoc(null);
    setErrorCode("VIEW_ONCE_CONSUMED");
    setError(
      "Access denied. You have already viewed this file and the file is closed."
    );
  }, []);

  const isActiveViewOnce = doc !== null && permission === "view_once";

  useLiveSync(
    (event) => {
      if (event?.type === "share:revoked" && event.reason === "view_once_consumed") {
        // Keep active view_once session open until refresh/navigation/close;
        // owners/admins still update their share list live.
        if (isActiveViewOnce) return;
      }
      if (!event && isActiveViewOnce) {
        // Avoid background/focus polling closing an active first-time view_once preview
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
      if (permission === "view_once") {
        closeViewOnce();
      }
    }

    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) {
        if (permission === "view_once") {
          closeViewOnce();
        }
        void loadDocument();
      }
    }

    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [closeViewOnce, loadDocument, permission]);

  async function handleDelete() {
    if (!confirm("Soft-delete this document and revoke all access?")) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/documents/${documentId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        broadcast({
          type: "document:deleted",
          documentId,
          reason: "document_deleted",
        });
        router.push("/dashboard/my-documents");
      } else {
        const body = await res.json();
        setError(body?.error?.message || "Delete failed");
      }
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-8 text-sm text-slate-400">
        Loading document...
      </div>
    );
  }

  if (errorCode === "VIEW_ONCE_CONSUMED") {
    return (
      <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-8 text-red-200">
        <div className="text-lg font-semibold text-white">Access Denied</div>
        <p className="mt-2 text-sm text-red-200">
          You have already viewed this file and the file is closed.
        </p>
        <div className="mt-5">
          <Link
            href="/dashboard/shared-with-me"
            className="inline-block rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            Back to Shared with me
          </Link>
        </div>
      </div>
    );
  }

  if (errorCode === "SHARE_EXPIRED") {
    return (
      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-8 text-amber-100">
        <div className="text-lg font-semibold text-white">
          This share has expired
        </div>
        <p className="mt-2 text-sm text-amber-200/90">
          Your temporary access to this document has ended and is no longer
          available.
        </p>
        <div className="mt-5">
          <Link
            href="/dashboard/shared-with-me"
            className="inline-block rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            Back to Shared with me
          </Link>
        </div>
      </div>
    );
  }

  if (error || !doc) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-8 text-sm text-red-300">
        {error || "Document not found"}
      </div>
    );
  }

  const showOpenTabLink =
    hasStoredObject &&
    permission !== "view_once" &&
    NATIVE_VIEW_LINK_MIMES.has(doc.mimeType);

  return (
    <div className="space-y-6">
      {permission === "view_once" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-purple-500/40 bg-purple-500/10 px-4 py-3 text-xs text-purple-200">
          <span>
            <strong>View once:</strong> This document can be viewed this single
            time only. Refreshing or leaving this page closes the file and
            denies further access.
          </span>
          <button
            type="button"
            onClick={closeViewOnce}
            className="rounded-md border border-purple-400/40 bg-purple-500/20 px-3 py-1 text-xs font-semibold text-purple-100 hover:bg-purple-500/30"
          >
            Close file
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/70 p-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-white">{doc.title}</h1>
            <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-xs font-medium text-sky-300">
              {permission === "view_once" ? "view once" : permission}
            </span>
          </div>
          <div className="mt-2 space-y-1 text-xs text-slate-400">
            <div>File: {doc.originalFilename}</div>
            <div>
              Type: {formatFileTypeLabel(doc.mimeType, doc.originalFilename)} •
              Size: {doc.sizeBytes} bytes
            </div>
            <div>Owner: {doc.ownerEmail}</div>
            {shareExpiresAt && (
              <div className="text-amber-300">
                Expires on {new Date(shareExpiresAt).toLocaleString()}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <LiveBadge />
          {showOpenTabLink && (
            <a
              href={`/api/documents/${doc.id}/view`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700"
            >
              View inline
            </a>
          )}

          {hasStoredObject && canDownload && (
            <a
              href={`/api/documents/${doc.id}/download`}
              className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
            >
              Download
            </a>
          )}

          {isOwnerOrAdmin && (
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20 disabled:opacity-50"
            >
              {deleting ? "Deleting..." : "Delete"}
            </button>
          )}
        </div>
      </div>

      <PreviewPane
        documentId={doc.id}
        mimeType={doc.mimeType}
        title={doc.title}
        canDownload={canDownload}
        hasStoredObject={hasStoredObject}
        onViewExpired={() => {
          if (permission === "view_once") {
            closeViewOnce();
          }
          void loadDocument();
        }}
      />

      {isOwnerOrAdmin && (
        <SharePanel
          documentId={doc.id}
          initialShares={shares}
          onChanged={loadDocument}
        />
      )}
    </div>
  );
}
