"use client";

import Link from "next/link";
import {
  Download,
  Eye,
  FileText,
  FolderInput,
  Info,
  MoreHorizontal,
  Share2,
  Trash2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  StatusBadge,
  getPermissionBadgeInfo,
} from "@/components/ui/StatusBadge";
import { formatFileTypeLabel } from "@/lib/upload/file-type-label";
import {
  formatBytes,
  formatDateShort,
  getFileBadgeText,
  getFileTypeStyle,
} from "@/lib/utils/format";

export interface DocumentListItem {
  id: string;
  shareId?: string;
  folderId?: string | null;
  title: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256?: string;
  createdAt: string;
  sharedAt?: string;
  permission?: string;
  expiresAt?: string | null;
  ownerEmail?: string;
}

export function DocumentActionMenu({
  doc,
  mode,
  onShare,
  onMoveToFolder,
  onViewDetails,
  onDelete,
}: {
  doc: DocumentListItem;
  mode: "owned" | "shared";
  onShare?: (doc: DocumentListItem) => void;
  onMoveToFolder?: (doc: DocumentListItem) => void;
  onViewDetails?: (doc: DocumentListItem) => void;
  onDelete?: (doc: DocumentListItem) => void;
}) {
  const canDownload = mode === "owned" || doc.permission === "download";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Actions for ${doc.title}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] transition hover:bg-[#F3F4F6] hover:text-[#111111]"
        >
          <MoreHorizontal size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href={`/dashboard/documents/${doc.id}`}>
            <Eye size={14} strokeWidth={1.75} />
            <span>Preview</span>
          </Link>
        </DropdownMenuItem>

        {canDownload && (
          <DropdownMenuItem asChild>
            <a href={`/api/documents/${doc.id}/download`}>
              <Download size={14} strokeWidth={1.75} />
              <span>Download</span>
            </a>
          </DropdownMenuItem>
        )}

        {mode === "owned" && onShare && (
          <DropdownMenuItem onClick={() => onShare(doc)}>
            <Share2 size={14} strokeWidth={1.75} />
            <span>Share</span>
          </DropdownMenuItem>
        )}

        {mode === "owned" && onMoveToFolder && (
          <DropdownMenuItem onClick={() => onMoveToFolder(doc)}>
            <FolderInput size={14} strokeWidth={1.75} />
            <span>Move to folder</span>
          </DropdownMenuItem>
        )}

        {onViewDetails && (
          <DropdownMenuItem onClick={() => onViewDetails(doc)}>
            <Info size={14} strokeWidth={1.75} />
            <span>View Details</span>
          </DropdownMenuItem>
        )}

        {mode === "owned" && onDelete && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => onDelete(doc)}
            >
              <Trash2 size={14} strokeWidth={1.75} />
              <span>Delete</span>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function DocumentGrid({
  documents,
  mode,
  onShare,
  onMoveToFolder,
  onViewDetails,
  onDelete,
}: {
  documents: DocumentListItem[];
  mode: "owned" | "shared";
  onShare?: (doc: DocumentListItem) => void;
  onMoveToFolder?: (doc: DocumentListItem) => void;
  onViewDetails?: (doc: DocumentListItem) => void;
  onDelete?: (doc: DocumentListItem) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {documents.map((doc) => {
        const typeStyle = getFileTypeStyle(doc.mimeType, doc.originalFilename);
        const badgeText = getFileBadgeText(doc.mimeType, doc.originalFilename);
        const permInfo =
          mode === "shared" ? getPermissionBadgeInfo(doc.permission) : null;

        return (
          <div
            key={doc.shareId ?? doc.id}
            className="group flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 transition-all duration-150 hover:border-[#2B2644]/30 hover:shadow-[0_4px_16px_-4px_rgba(43,38,68,0.08)]"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <Link
                  href={`/dashboard/documents/${doc.id}`}
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border px-0.5 font-semibold tracking-tight ${badgeText.length >= 4 ? "text-[10px]" : "text-[11px]"} ${typeStyle.badgeBg} ${typeStyle.badgeText} ${typeStyle.badgeBorder}`}
                  aria-label={`Open ${doc.title}`}
                >
                  {badgeText}
                </Link>

                <DocumentActionMenu
                  doc={doc}
                  mode={mode}
                  onShare={onShare}
                  onMoveToFolder={onMoveToFolder}
                  onViewDetails={onViewDetails}
                  onDelete={onDelete}
                />
              </div>

              <Link
                href={`/dashboard/documents/${doc.id}`}
                className="mt-3.5 block"
              >
                <h3
                  className="truncate text-[14px] font-semibold text-[#111111] transition group-hover:text-[#2B2644]"
                  title={doc.title}
                >
                  {doc.title}
                </h3>
                <p
                  className="mt-0.5 truncate text-[12px] text-[#98A2B3]"
                  title={doc.originalFilename}
                >
                  {doc.originalFilename}
                </p>
              </Link>
            </div>

            <div className="mt-4 space-y-2 border-t border-[#F3F4F6] pt-3">
              <div className="flex items-center justify-between text-[12px] text-[#667085]">
                <span className="tabular-nums">{formatBytes(doc.sizeBytes)}</span>
                <span className="tabular-nums">
                  {formatDateShort(doc.sharedAt ?? doc.createdAt)}
                </span>
              </div>

              {mode === "shared" && permInfo ? (
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge label={permInfo.label} tone={permInfo.tone} />
                  {doc.ownerEmail && (
                    <span
                      className="truncate text-[11px] text-[#98A2B3]"
                      title={doc.ownerEmail}
                    >
                      {doc.ownerEmail}
                    </span>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#667085]">
                    {typeStyle.label}
                  </span>
                  <Link
                    href={`/dashboard/documents/${doc.id}`}
                    className="text-[12px] font-semibold text-[#2B2644] hover:underline"
                  >
                    Open
                  </Link>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function DocumentTable({
  documents,
  mode,
  onShare,
  onMoveToFolder,
  onViewDetails,
  onDelete,
}: {
  documents: DocumentListItem[];
  mode: "owned" | "shared";
  onShare?: (doc: DocumentListItem) => void;
  onMoveToFolder?: (doc: DocumentListItem) => void;
  onViewDetails?: (doc: DocumentListItem) => void;
  onDelete?: (doc: DocumentListItem) => void;
}) {
  if (documents.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title={
          mode === "owned" ? "Your vault is empty" : "No shared documents yet"
        }
        description={
          mode === "owned"
            ? "Upload your first document to get started."
            : "Documents shared with you will appear here."
        }
      />
    );
  }

  return (
    <div className="tv-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[700px] text-left text-[13px]">
          <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[12px] font-medium text-[#667085]">
            <tr>
              <th scope="col" className="px-5 py-3">
                Name
              </th>
              <th scope="col" className="px-4 py-3">
                Type
              </th>
              <th scope="col" className="px-4 py-3">
                Size
              </th>
              <th scope="col" className="px-4 py-3">
                {mode === "shared" ? "Shared Date" : "Date Uploaded"}
              </th>
              {mode === "shared" && (
                <th scope="col" className="px-4 py-3">
                  Shared By
                </th>
              )}
              <th scope="col" className="px-4 py-3">
                {mode === "shared" ? "Permission" : "Sharing"}
              </th>
              <th scope="col" className="px-5 py-3 text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3F4F6]">
            {documents.map((doc) => {
              const typeStyle = getFileTypeStyle(
                doc.mimeType,
                doc.originalFilename
              );
              const badgeText = getFileBadgeText(
                doc.mimeType,
                doc.originalFilename
              );
              const permInfo =
                mode === "shared"
                  ? getPermissionBadgeInfo(doc.permission)
                  : null;

              return (
                <tr
                  key={doc.shareId ?? doc.id}
                  className="transition-colors hover:bg-[#F9FAFB]"
                >
                  <td className="max-w-[260px] px-5 py-3.5">
                    <Link
                      href={`/dashboard/documents/${doc.id}`}
                      className="group flex items-center gap-3"
                    >
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border px-0.5 font-semibold tracking-tight ${badgeText.length >= 4 ? "text-[9px]" : "text-[10px]"} ${typeStyle.badgeBg} ${typeStyle.badgeText} ${typeStyle.badgeBorder}`}
                      >
                        {badgeText}
                      </span>
                      <div className="min-w-0">
                        <div
                          className="truncate font-semibold text-[#111111] group-hover:text-[#2B2644] group-hover:underline"
                          title={doc.title}
                        >
                          {doc.title}
                        </div>
                        <div
                          className="truncate text-[11px] text-[#98A2B3]"
                          title={doc.originalFilename}
                        >
                          {doc.originalFilename}
                        </div>
                      </div>
                    </Link>
                  </td>
                  <td className="px-4 py-3.5 text-[#667085]">
                    {formatFileTypeLabel(doc.mimeType, doc.originalFilename)}
                  </td>
                  <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-[#111111]">
                    {formatBytes(doc.sizeBytes)}
                  </td>
                  <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-[#667085]">
                    {formatDateShort(doc.sharedAt ?? doc.createdAt)}
                  </td>
                  {mode === "shared" && (
                    <td
                      className="max-w-[180px] truncate px-4 py-3.5 text-[#667085]"
                      title={doc.ownerEmail || "—"}
                    >
                      {doc.ownerEmail || "—"}
                    </td>
                  )}
                  <td className="px-4 py-3.5">
                    {mode === "shared" && permInfo ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge
                          label={permInfo.label}
                          tone={permInfo.tone}
                        />
                        {doc.expiresAt && (
                          <span className="tabular-nums text-[11px] text-[#98A2B3]">
                            Expires {formatDateShort(doc.expiresAt)}
                          </span>
                        )}
                      </div>
                    ) : (
                      <StatusBadge label="Owned" tone="neutral" />
                    )}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        href={`/dashboard/documents/${doc.id}`}
                        className="tv-btn-secondary min-h-[32px] px-3 py-1 text-[12px]"
                      >
                        Open
                      </Link>
                      <DocumentActionMenu
                        doc={doc}
                        mode={mode}
                        onShare={onShare}
                        onMoveToFolder={onMoveToFolder}
                        onViewDetails={onViewDetails}
                        onDelete={onDelete}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
