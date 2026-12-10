"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Download, ExternalLink, Trash2 } from "lucide-react";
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
      <div className="dash-panel space-y-3 p-6">
        <div className="h-6 w-1/3 rounded bg-[var(--bg-panel-elevated)]" />
        <div className="h-[480px] w-full rounded-lg bg-[var(--bg-panel-elevated)]/60" />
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
        if (
          res.status === 404 &&
          wasOpenRef.current &&
          shareExpiresAtRef.current
        ) {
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
      if (
        event?.type === "share:revoked" &&
        event.reason === "view_once_consumed"
      ) {
        if (isActiveViewOnce) return;
      }
      if (!event && isActiveViewOnce) {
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
      <div className="dash-panel p-8 text-sm text-[var(--text-secondary)]">
        Loading document...
      </div>
    );
  }

  if (errorCode === "VIEW_ONCE_CONSUMED") {
    return (
      <div className="dash-panel border-[var(--accent-red)]/40 bg-[var(--accent-red)]/10 p-8">
        <div className="text-lg font-semibold text-[var(--text-primary)]">
          Access Denied
        </div>
        <p className="mt-2 text-sm text-[var(--accent-red)]">
          You have already viewed this file and the file is closed.
        </p>
        <div className="mt-5">
          <Link href="/dashboard/shared-with-me" className="dash-pill text-xs">
            Back to Shared with me
          </Link>
        </div>
      </div>
    );
  }

  if (errorCode === "SHARE_EXPIRED") {
    return (
      <div className="dash-panel border-[var(--accent-amber)]/40 bg-[var(--accent-amber)]/10 p-8">
        <div className="text-lg font-semibold text-[var(--text-primary)]">
          This share has expired
        </div>
        <p className="mt-2 text-sm text-[var(--accent-amber)]">
          Your temporary access to this document has ended and is no longer
          available.
        </p>
        <div className="mt-5">
          <Link href="/dashboard/shared-with-me" className="dash-pill text-xs">
            Back to Shared with me
          </Link>
        </div>
      </div>
    );
  }

  if (error || !doc) {
    return (
      <div className="dash-panel border-[var(--accent-red)]/30 bg-[var(--accent-red)]/10 p-8 text-sm text-[var(--accent-red)]">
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
        <div className="dash-panel flex flex-wrap items-center justify-between gap-3 border-[var(--accent-purple)]/50 bg-[var(--accent-purple)]/15 px-4 py-3 text-xs text-[var(--text-primary)]">
          <span>
            <strong>View once:</strong> This document can be viewed this single
            time only. Refreshing or leaving this page closes the file and
            denies further access.
          </span>
          <button
            type="button"
            onClick={closeViewOnce}
            className="dash-pill text-xs"
          >
            Close file
          </button>
        </div>
      )}

      <div className="dash-panel flex flex-wrap items-start justify-between gap-4 p-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-[var(--accent-teal)]">
              {doc.title}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-teal)]/40 bg-[var(--accent-teal-dim)] px-2.5 py-0.5 text-xs font-medium text-[var(--accent-teal)]">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-[var(--accent-teal)]"
              />
              <span>
                {permission === "view_once" ? "view once" : permission}
              </span>
            </span>
          </div>
          <div className="mt-2 space-y-1 text-xs text-[var(--text-secondary)]">
            <div>File: {doc.originalFilename}</div>
            <div className="tabular-nums">
              Type: {formatFileTypeLabel(doc.mimeType, doc.originalFilename)} ·
              Size: {doc.sizeBytes} bytes
            </div>
            <div>Owner: {doc.ownerEmail}</div>
            {shareExpiresAt && (
              <div className="tabular-nums text-[var(--accent-amber)]">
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
              className="dash-pill text-xs"
            >
              <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>View inline</span>
            </a>
          )}

          {hasStoredObject && canDownload && (
            <a
              href={`/api/documents/${doc.id}/download`}
              className="dash-pill-teal text-xs"
            >
              <Download size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Download</span>
            </a>
          )}

          {isOwnerOrAdmin && (
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="dash-pill border-[var(--accent-red)]/40 text-xs text-[var(--accent-red)] hover:border-[var(--accent-red)]"
            >
              <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>{deleting ? "Deleting..." : "Delete"}</span>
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
