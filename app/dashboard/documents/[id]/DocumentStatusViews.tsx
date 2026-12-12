"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Download,
  ExternalLink,
  Share2,
  ShieldAlert,
} from "lucide-react";
import { DeleteButton } from "@/components/ui/DeleteButton";
import {
  StatusBadge,
  getPermissionBadgeInfo,
} from "@/components/ui/StatusBadge";
import { formatFileTypeLabel } from "@/lib/upload/file-type-label";
import { formatBytes, formatDateTime } from "@/lib/utils/format";
import type { DocumentDetail } from "./useDocumentDetail";

export function DocumentStatusView({
  loading,
  errorCode,
  error,
}: {
  loading: boolean;
  errorCode: string | null;
  error: string | null;
}) {
  if (loading) {
    return (
      <div className="tv-card space-y-3 p-8">
        <div className="h-6 w-56 animate-pulse rounded-lg bg-[#F3F4F6]" />
        <div className="h-4 w-80 animate-pulse rounded-lg bg-[#F3F4F6]" />
      </div>
    );
  }

  if (errorCode === "VIEW_ONCE_CONSUMED") {
    return (
      <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-8">
        <div className="flex items-center gap-2.5 text-[18px] font-semibold text-[#111111]">
          <ShieldAlert size={20} className="text-[#DC2626]" aria-hidden="true" />
          <span>Access Denied</span>
        </div>
        <p className="mt-2 text-[14px] text-[#DC2626]">
          You have already viewed this file and the file is closed.
        </p>
        <div className="mt-5">
          <Link href="/dashboard/shared-with-me" className="tv-btn-secondary">
            <ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Back to Shared With Me</span>
          </Link>
        </div>
      </div>
    );
  }

  if (errorCode === "SHARE_EXPIRED") {
    return (
      <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-8">
        <div className="flex items-center gap-2.5 text-[18px] font-semibold text-[#111111]">
          <ShieldAlert size={20} className="text-[#D97706]" aria-hidden="true" />
          <span>This share has expired</span>
        </div>
        <p className="mt-2 text-[14px] text-[#B45309]">
          Your temporary access to this document has ended and is no longer
          available.
        </p>
        <div className="mt-5">
          <Link href="/dashboard/shared-with-me" className="tv-btn-secondary">
            <ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Back to Shared With Me</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-8 text-[14px] text-[#DC2626]">
      {error || "Document not found"}
    </div>
  );
}

export function ViewOnceBanner({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DDD6FE] bg-[#ECEAF2] px-4 py-3 text-[13px] text-[#2B2644]">
      <span>
        <strong>View once:</strong> This document can be viewed this single time
        only. Refreshing or leaving this page closes the file and denies further
        access.
      </span>
      <button
        type="button"
        onClick={onClose}
        className="tv-btn-secondary min-h-[32px] px-3 py-1 text-[12px]"
      >
        Close file
      </button>
    </div>
  );
}

export function DocumentHeaderCard({
  doc,
  permission,
  shareExpiresAt,
  showOpenTabLink,
  showDownloadLink,
  isOwnerOrAdmin,
  deleting,
  onOpenShare,
  onRequestDelete,
}: {
  doc: DocumentDetail;
  permission: string;
  shareExpiresAt: string | null;
  showOpenTabLink: boolean;
  showDownloadLink: boolean;
  isOwnerOrAdmin: boolean;
  deleting: boolean;
  onOpenShare?: () => void;
  onRequestDelete: () => void;
}) {
  const permInfo = getPermissionBadgeInfo(permission);

  return (
    <div className="tv-card flex flex-wrap items-start justify-between gap-4 p-6">
      <div className="min-w-0">
        <Link
          href={
            isOwnerOrAdmin
              ? "/dashboard/my-documents"
              : "/dashboard/shared-with-me"
          }
          className="mb-3 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#667085] transition hover:text-[#111111]"
        >
          <ArrowLeft size={13} strokeWidth={1.75} aria-hidden="true" />
          <span>
            {isOwnerOrAdmin ? "Back to My Documents" : "Back to Shared With Me"}
          </span>
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[#111111]">
            {doc.title}
          </h1>
          <StatusBadge label={permInfo.label} tone={permInfo.tone} />
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#667085]">
          <span>File: {doc.originalFilename}</span>
          <span>
            {formatFileTypeLabel(doc.mimeType, doc.originalFilename)} ·{" "}
            <span className="tabular-nums">{formatBytes(doc.sizeBytes)}</span>
          </span>
          <span>Owner: {doc.ownerEmail}</span>
          <span>Uploaded: {formatDateTime(doc.createdAt)}</span>
          {shareExpiresAt && (
            <span className="tabular-nums font-medium text-[#D97706]">
              Expires {formatDateTime(shareExpiresAt)}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {showOpenTabLink && (
          <a
            href={`/api/documents/${doc.id}/view`}
            target="_blank"
            rel="noopener noreferrer"
            className="tv-btn-secondary min-h-[36px] px-3.5 text-[12px]"
          >
            <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>View inline</span>
          </a>
        )}

        {showDownloadLink && (
          <a
            href={`/api/documents/${doc.id}/download`}
            className="tv-btn-primary min-h-[36px] px-3.5 text-[12px]"
          >
            <Download size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Download</span>
          </a>
        )}

        {isOwnerOrAdmin && onOpenShare && (
          <button
            type="button"
            onClick={onOpenShare}
            className="tv-btn-secondary min-h-[36px] px-3.5 text-[12px]"
          >
            <Share2 size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Share</span>
          </button>
        )}

        {isOwnerOrAdmin && (
          <DeleteButton
            label="Delete"
            ariaLabel={`Delete ${doc.title}`}
            loading={deleting}
            onConfirm={onRequestDelete}
          />
        )}
      </div>
    </div>
  );
}
