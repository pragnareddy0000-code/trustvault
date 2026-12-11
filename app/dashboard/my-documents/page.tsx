"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowUpDown,
  Check,
  Download,
  ExternalLink,
  FolderOpen,
  LayoutGrid,
  List,
  Search,
  Share2,
  Upload,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { EmptyState } from "@/components/ui/EmptyState";
import { FolderCard, type FolderItem } from "@/components/ui/FolderCard";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  DocumentGrid,
  DocumentTable,
  type DocumentListItem,
} from "@/components/DocumentTable";
import { FileUploadDialog } from "@/components/FileUploadDialog";
import { ShareModal } from "@/components/ShareModal";
import {
  useBroadcastLiveEvent,
  useLiveSync,
} from "@/components/RealtimeProvider";
import { formatFileTypeLabel } from "@/lib/upload/file-type-label";
import {
  formatBytes,
  formatDateTime,
  getFileCategory,
  type FileCategory,
} from "@/lib/utils/format";

type SortKey =
  | "newest"
  | "oldest"
  | "name_asc"
  | "name_desc"
  | "size_desc"
  | "size_asc";

const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: "newest", label: "Recently uploaded" },
  { value: "oldest", label: "Oldest first" },
  { value: "name_asc", label: "Name A–Z" },
  { value: "name_desc", label: "Name Z–A" },
  { value: "size_desc", label: "Size (largest)" },
  { value: "size_asc", label: "Size (smallest)" },
];

const TYPE_FILTER_OPTIONS: Array<{ value: "all" | FileCategory; label: string }> =
  [
    { value: "all", label: "All types" },
    { value: "pdf", label: "PDF" },
    { value: "word", label: "Word" },
    { value: "excel", label: "Excel & CSV" },
    { value: "powerpoint", label: "PowerPoint" },
    { value: "image", label: "Images" },
    { value: "text", label: "Text & JSON" },
    { value: "archive", label: "ZIP Archives" },
  ];

function DocumentDetailsDrawer({
  doc,
  onClose,
  onShare,
  onDelete,
}: {
  doc: DocumentListItem | null;
  onClose: () => void;
  onShare: (doc: DocumentListItem) => void;
  onDelete: (doc: DocumentListItem) => void;
}) {
  useEffect(() => {
    if (!doc) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [doc, onClose]);

  if (!doc) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="doc-details-title"
        className="flex h-full w-full max-w-md flex-col justify-between border-l border-[#E5E7EB] bg-white p-6 shadow-2xl"
      >
        <div className="space-y-6 overflow-y-auto">
          <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-wide text-[#2B2644] uppercase">
                Document Details
              </p>
              <h2
                id="doc-details-title"
                className="mt-1 break-words text-[18px] font-semibold text-[#111111]"
              >
                {doc.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details panel"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F5F5] hover:text-[#111111]"
            >
              <X size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <dl className="space-y-3.5 text-[13px]">
            <div>
              <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                Original Filename
              </dt>
              <dd className="mt-0.5 break-all font-medium text-[#111111]">
                {doc.originalFilename}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                File Type
              </dt>
              <dd className="mt-0.5 text-[#111111]">
                {formatFileTypeLabel(doc.mimeType, doc.originalFilename)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                File Size
              </dt>
              <dd className="tabular-nums mt-0.5 text-[#111111]">
                {formatBytes(doc.sizeBytes)} ({doc.sizeBytes.toLocaleString()}{" "}
                bytes)
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                Uploaded
              </dt>
              <dd className="tabular-nums mt-0.5 text-[#111111]">
                {formatDateTime(doc.createdAt)}
              </dd>
            </div>
            {doc.sha256 && (
              <div>
                <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                  SHA-256 Digest
                </dt>
                <dd className="mt-0.5 break-all rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-2 font-mono text-[11px] text-[#667085]">
                  {doc.sha256}
                </dd>
              </div>
            )}
          </dl>
        </div>

        <div className="space-y-2.5 border-t border-[#E5E7EB] pt-4">
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/dashboard/documents/${doc.id}`}
              className="tv-btn-primary flex-1"
            >
              <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Open Preview</span>
            </Link>
            <a
              href={`/api/documents/${doc.id}/download`}
              className="tv-btn-secondary"
            >
              <Download size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Download</span>
            </a>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => onShare(doc)}
              className="tv-btn-secondary flex-1"
            >
              <Share2 size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Manage Sharing</span>
            </button>
            <DeleteButton
              label="Delete"
              ariaLabel={`Delete ${doc.title}`}
              onConfirm={() => onDelete(doc)}
            />
          </div>
        </div>
      </aside>
    </div>
  );
}

function MyDocumentsContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams?.get("q") ?? "";

  const [docs, setDocs] = useState<DocumentListItem[]>([]);
  const [folders] = useState<FolderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(initialQuery);
  const [typeFilter, setTypeFilter] = useState<"all" | FileCategory>("all");
  const [sortBy, setSortBy] = useState<SortKey>("newest");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  const [uploadOpen, setUploadOpen] = useState(false);
  const [shareDoc, setShareDoc] = useState<DocumentListItem | null>(null);
  const [detailsDoc, setDetailsDoc] = useState<DocumentListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentListItem | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const broadcast = useBroadcastLiveEvent();

  const loadDocs = useCallback(async () => {
    try {
      const res = await fetch("/api/documents?scope=owned", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setDocs(data.documents ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDocs();
  }, [loadDocs]);

  useLiveSync(loadDocs, {
    eventTypes: [
      "document:created",
      "document:deleted",
      "share:created",
      "share:updated",
      "share:revoked",
    ],
  });

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = docs.filter((doc) => {
      if (typeFilter !== "all") {
        const cat = getFileCategory(doc.mimeType, doc.originalFilename);
        if (cat !== typeFilter) return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.originalFilename.toLowerCase().includes(q) ||
        formatFileTypeLabel(doc.mimeType, doc.originalFilename)
          .toLowerCase()
          .includes(q)
      );
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case "oldest":
          return (
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );
        case "name_asc":
          return a.title.localeCompare(b.title);
        case "name_desc":
          return b.title.localeCompare(a.title);
        case "size_desc":
          return b.sizeBytes - a.sizeBytes;
        case "size_asc":
          return a.sizeBytes - b.sizeBytes;
        case "newest":
        default:
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
      }
    });
  }, [docs, search, typeFilter, sortBy]);

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/documents/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setDeleteError(body?.error?.message || "Failed to delete document.");
        return;
      }
      broadcast({
        type: "document:deleted",
        documentId: deleteTarget.id,
        reason: "document_deleted",
      });
      if (detailsDoc?.id === deleteTarget.id) {
        setDetailsDoc(null);
      }
      setDeleteTarget(null);
      await loadDocs();
    } catch {
      setDeleteError("Network error while deleting document.");
    } finally {
      setDeleting(false);
    }
  }

  const activeSortLabel =
    SORT_OPTIONS.find((opt) => opt.value === sortBy)?.label ?? "Sort";
  const hasFilters = search.trim().length > 0 || typeFilter !== "all";

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Documents"
        subtitle="Organize, manage and securely access your files."
        action={
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="tv-btn-primary"
          >
            <Upload size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Upload Document</span>
          </button>
        }
      />

      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search
              size={15}
              strokeWidth={1.75}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#98A2B3]"
            />
            <label htmlFor="my-docs-search" className="sr-only">
              Search documents
            </label>
            <input
              id="my-docs-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search documents..."
              className="tv-input pl-9"
            />
          </div>

          <label htmlFor="my-docs-type-filter" className="sr-only">
            Filter by file type
          </label>
          <select
            id="my-docs-type-filter"
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as "all" | FileCategory)
            }
            className="tv-input w-auto min-w-[140px]"
          >
            {TYPE_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Sort documents"
                className="tv-btn-secondary"
              >
                <ArrowUpDown size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>{activeSortLabel}</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-52">
              <DropdownMenuLabel className="text-[11px] font-semibold text-[#98A2B3] uppercase">
                Sort by
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {SORT_OPTIONS.map((opt) => (
                <DropdownMenuItem
                  key={opt.value}
                  onClick={() => setSortBy(opt.value)}
                  className="justify-between"
                >
                  <span>{opt.label}</span>
                  {sortBy === opt.value && (
                    <Check size={14} className="text-[#2B2644]" />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="flex items-center justify-end gap-2">
          <div
            role="group"
            aria-label="Document view layout"
            className="inline-flex rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
              aria-pressed={viewMode === "grid"}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition ${
                viewMode === "grid"
                  ? "bg-white text-[#111111] shadow-2xs"
                  : "text-[#667085] hover:text-[#111111]"
              }`}
            >
              <LayoutGrid size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-label="List view"
              aria-pressed={viewMode === "list"}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition ${
                viewMode === "list"
                  ? "bg-white text-[#111111] shadow-2xs"
                  : "text-[#667085] hover:text-[#111111]"
              }`}
            >
              <List size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Folders Section */}
      <section aria-labelledby="folders-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="folders-heading"
            className="text-[16px] font-semibold text-[#111111]"
          >
            Folders
          </h2>
          <span className="text-[12px] text-[#98A2B3]">
            Vault Root
          </span>
        </div>

        {folders.length === 0 ? (
          <div className="flex items-center gap-3.5 rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-5 py-4 text-[13px] text-[#667085]">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECEAF2] text-[#2B2644]">
              <FolderOpen size={17} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div>
              <p className="font-medium text-[#111111]">No folders in this vault</p>
              <p className="text-[12px] text-[#667085]">
                Folder organization is not enabled on this server. Uploaded
                documents are listed directly below.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {folders.map((folder) => (
              <FolderCard key={folder.id} folder={folder} />
            ))}
          </div>
        )}
      </section>

      {/* Files Section */}
      <section aria-labelledby="files-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <h2
              id="files-heading"
              className="text-[16px] font-semibold text-[#111111]"
            >
              Files
            </h2>
            <span className="tabular-nums rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[12px] font-medium text-[#667085]">
              {filteredDocs.length}
            </span>
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setTypeFilter("all");
              }}
              className="text-[12px] font-medium text-[#2B2644] hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>

        {loading ? (
          <div className="tv-card space-y-3 p-6">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-12 w-full animate-pulse rounded-xl bg-[#F3F4F6]"
              />
            ))}
          </div>
        ) : docs.length === 0 ? (
          <EmptyState
            icon={FolderOpen}
            title="Your vault is empty"
            description="Upload your first document to get started."
            action={
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="tv-btn-primary"
              >
                <Upload size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>Upload Document</span>
              </button>
            }
          />
        ) : filteredDocs.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matching documents found."
            description="Try adjusting your search query or file type filter."
            action={
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setTypeFilter("all");
                }}
                className="tv-btn-secondary"
              >
                Reset filters
              </button>
            }
          />
        ) : viewMode === "grid" ? (
          <DocumentGrid
            documents={filteredDocs}
            mode="owned"
            onShare={(doc) => setShareDoc(doc)}
            onViewDetails={(doc) => setDetailsDoc(doc)}
            onDelete={(doc) => {
              setDeleteError(null);
              setDeleteTarget(doc);
            }}
          />
        ) : (
          <DocumentTable
            documents={filteredDocs}
            mode="owned"
            onShare={(doc) => setShareDoc(doc)}
            onViewDetails={(doc) => setDetailsDoc(doc)}
            onDelete={(doc) => {
              setDeleteError(null);
              setDeleteTarget(doc);
            }}
          />
        )}
      </section>

      <FileUploadDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={() => void loadDocs()}
      />

      <ShareModal
        open={Boolean(shareDoc)}
        documentId={shareDoc?.id ?? null}
        documentTitle={shareDoc?.title}
        onClose={() => setShareDoc(null)}
        onChanged={() => void loadDocs()}
      />

      <DocumentDetailsDrawer
        doc={detailsDoc}
        onClose={() => setDetailsDoc(null)}
        onShare={(doc) => setShareDoc(doc)}
        onDelete={(doc) => {
          setDeleteError(null);
          setDeleteTarget(doc);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this document?"
        itemName={deleteTarget?.title}
        description="This action will remove the selected document from your vault and immediately revoke all active shares."
        confirmLabel="Delete document"
        destructive
        loading={deleting}
        error={deleteError}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleting) {
            setDeleteError(null);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}

export default function MyDocumentsPage() {
  return (
    <Suspense
      fallback={
        <div className="tv-card space-y-3 p-6">
          <div className="h-8 w-48 animate-pulse rounded-lg bg-[#F3F4F6]" />
          <div className="h-12 w-full animate-pulse rounded-xl bg-[#F3F4F6]" />
        </div>
      }
    >
      <MyDocumentsContent />
    </Suspense>
  );
}
