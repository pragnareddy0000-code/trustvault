"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  Folder,
  FolderInput,
  FolderPlus,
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
import { NativeDialog } from "@/components/ui/NativeDialog";
import {
  FolderCard,
  FolderTable,
  type FolderItem,
} from "@/components/ui/FolderCard";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  DocumentGrid,
  DocumentTable,
  type DocumentListItem,
} from "@/components/DocumentTable";
import { FileUploadDialog } from "@/components/FileUploadDialog";
import {
  FolderNameDialog,
  MoveToFolderDialog,
} from "@/components/FolderDialogs";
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
    { value: "all", label: "All file types" },
    { value: "pdf", label: "PDF" },
    { value: "word", label: "Word" },
    { value: "excel", label: "Excel & CSV" },
    { value: "powerpoint", label: "PowerPoint" },
    { value: "image", label: "Images" },
    { value: "video", label: "Videos (MP4)" },
    { value: "text", label: "Text & JSON" },
    { value: "archive", label: "ZIP Archives" },
  ];

function DocumentDetailsDrawer({
  doc,
  folderName,
  onClose,
  onShare,
  onMoveToFolder,
  onDelete,
}: {
  doc: DocumentListItem | null;
  folderName?: string | null;
  onClose: () => void;
  onShare: (doc: DocumentListItem) => void;
  onMoveToFolder: (doc: DocumentListItem) => void;
  onDelete: (doc: DocumentListItem) => void;
}) {
  if (!doc) return null;

  return (
    <NativeDialog
      open={Boolean(doc)}
      variant="drawer"
      ariaLabelledBy="doc-details-title"
      onClose={onClose}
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
                Location
              </dt>
              <dd className="mt-0.5 text-[#111111]">
                {folderName || "Vault Root"}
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
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => onShare(doc)}
              className="tv-btn-secondary flex-1"
            >
              <Share2 size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Share</span>
            </button>
            <button
              type="button"
              onClick={() => onMoveToFolder(doc)}
              className="tv-btn-secondary flex-1"
            >
              <FolderInput size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Move</span>
            </button>
            <DeleteButton
              label="Delete"
              ariaLabel={`Delete ${doc.title}`}
              onConfirm={() => onDelete(doc)}
            />
          </div>
        </div>
    </NativeDialog>
  );
}

function MyDocumentsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQuery = searchParams?.get("q") ?? "";
  const urlFolderId = searchParams?.get("folder") ?? null;

  const [docs, setDocs] = useState<DocumentListItem[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(initialQuery);
  const [typeFilter, setTypeFilter] = useState<"all" | FileCategory>("all");
  const [sortBy, setSortBy] = useState<SortKey>("newest");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  const [uploadOpen, setUploadOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [renameFolderTarget, setRenameFolderTarget] =
    useState<FolderItem | null>(null);
  const [deleteFolderTarget, setDeleteFolderTarget] =
    useState<FolderItem | null>(null);
  const [deletingFolder, setDeletingFolder] = useState(false);
  const [deleteFolderError, setDeleteFolderError] = useState<string | null>(
    null
  );

  const [moveDocTarget, setMoveDocTarget] = useState<DocumentListItem | null>(
    null
  );
  const [shareDoc, setShareDoc] = useState<DocumentListItem | null>(null);
  const [detailsDoc, setDetailsDoc] = useState<DocumentListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentListItem | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const broadcast = useBroadcastLiveEvent();
  const inFlightLoadRef = useRef<Promise<void> | null>(null);

  const loadVault = useCallback(async () => {
    if (inFlightLoadRef.current) {
      return inFlightLoadRef.current;
    }

    const promise = (async () => {
      try {
        const [docsRes, foldersRes] = await Promise.all([
          fetch("/api/documents?scope=owned", { cache: "no-store" }),
          fetch("/api/folders", { cache: "no-store" }),
        ]);

        if (docsRes.ok) {
          const data = await docsRes.json();
          setDocs(data.documents ?? []);
        }
        if (foldersRes.ok) {
          const data = await foldersRes.json();
          setFolders(data.folders ?? []);
        }
      } finally {
        setLoading(false);
        inFlightLoadRef.current = null;
      }
    })();

    inFlightLoadRef.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    void loadVault();
  }, [loadVault]);

  useLiveSync(loadVault, {
    eventTypes: [
      "document:created",
      "document:updated",
      "document:deleted",
      "folder:created",
      "folder:updated",
      "folder:deleted",
      "share:created",
      "share:updated",
      "share:revoked",
    ],
  });

  const folderMap = useMemo(() => {
    const map = new Map<string, FolderItem>();
    for (const f of folders) {
      map.set(f.id, f);
    }
    return map;
  }, [folders]);

  const currentFolder = useMemo(() => {
    if (!urlFolderId) return null;
    return folderMap.get(urlFolderId) ?? null;
  }, [folderMap, urlFolderId]);

  const activeFolderId = currentFolder ? currentFolder.id : null;

  const breadcrumbs = useMemo(() => {
    const chain: FolderItem[] = [];
    let cursor = currentFolder;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      chain.unshift(cursor);
      cursor = cursor.parentId ? folderMap.get(cursor.parentId) ?? null : null;
    }
    return chain;
  }, [currentFolder, folderMap]);

  const navigateToFolder = useCallback(
    (folderId: string | null) => {
      const params = new URLSearchParams(searchParams?.toString() ?? "");
      if (folderId) {
        params.set("folder", folderId);
      } else {
        params.delete("folder");
      }
      const query = params.toString();
      router.push(
        query ? `/dashboard/my-documents?${query}` : "/dashboard/my-documents"
      );
    },
    [router, searchParams]
  );

  const visibleFolders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return folders.filter((folder) => {
      if ((folder.parentId ?? null) !== activeFolderId) return false;
      if (q && !folder.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [folders, activeFolderId, search]);

  const scopedDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    // Inside a folder, show documents in that folder.
    // At root with no search query, show unfiled root documents; with a search query, search across all owned documents.
    if (activeFolderId !== null) {
      return docs.filter((doc) => (doc.folderId ?? null) === activeFolderId);
    }
    if (q.length > 0) {
      return docs;
    }
    return docs.filter((doc) => (doc.folderId ?? null) === null);
  }, [docs, activeFolderId, search]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = scopedDocs.filter((doc) => {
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
  }, [scopedDocs, search, typeFilter, sortBy]);

  async function handleCreateFolder(name: string): Promise<string | null> {
    try {
      const res = await fetch("/api/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          parentId: activeFolderId,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        return body?.error?.message || "Failed to create folder.";
      }
      if (body?.folder) {
        setFolders((prev) => [
          { ...body.folder, documentCount: 0 },
          ...prev,
        ]);
      }
      broadcast({ type: "folder:created" });
      return null;
    } catch {
      return "Network error while creating folder.";
    }
  }

  async function handleRenameFolder(name: string): Promise<string | null> {
    if (!renameFolderTarget) return "Folder not selected.";
    try {
      const res = await fetch(`/api/folders/${renameFolderTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        return body?.error?.message || "Failed to rename folder.";
      }
      if (body?.folder) {
        setFolders((prev) =>
          prev.map((f) =>
            f.id === renameFolderTarget.id
              ? { ...f, ...body.folder, documentCount: f.documentCount }
              : f
          )
        );
      }
      broadcast({ type: "folder:updated" });
      return null;
    } catch {
      return "Network error while renaming folder.";
    }
  }

  async function handleConfirmDeleteFolder() {
    if (!deleteFolderTarget || deletingFolder) return;
    setDeletingFolder(true);
    setDeleteFolderError(null);
    try {
      const res = await fetch(`/api/folders/${deleteFolderTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setDeleteFolderError(
          body?.error?.message || "Failed to delete folder."
        );
        return;
      }
      const deletedId = deleteFolderTarget.id;
      const fallbackParent = deleteFolderTarget.parentId ?? null;
      setFolders((prev) =>
        prev
          .filter((f) => f.id !== deletedId)
          .map((f) =>
            f.parentId === deletedId ? { ...f, parentId: fallbackParent } : f
          )
      );
      setDocs((prev) =>
        prev.map((d) =>
          (d.folderId ?? null) === deletedId
            ? { ...d, folderId: fallbackParent }
            : d
        )
      );
      setDeleteFolderTarget(null);
      if (activeFolderId === deletedId) {
        navigateToFolder(fallbackParent);
      }
      broadcast({ type: "folder:deleted" });
      broadcast({ type: "document:updated" });
    } catch {
      setDeleteFolderError("Network error while deleting folder.");
    } finally {
      setDeletingFolder(false);
    }
  }

  async function handleMoveDocument(folderId: string | null): Promise<string | null> {
    if (!moveDocTarget) return "No document selected.";
    try {
      const res = await fetch(`/api/documents/${moveDocTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        return body?.error?.message || "Failed to move document.";
      }
      const movedId = moveDocTarget.id;
      const previousFolderId = moveDocTarget.folderId ?? null;
      setDocs((prev) =>
        prev.map((d) => (d.id === movedId ? { ...d, folderId } : d))
      );
      if (previousFolderId !== folderId) {
        setFolders((prev) =>
          prev.map((f) => {
            if (f.id === previousFolderId) {
              return {
                ...f,
                documentCount: Math.max(0, (f.documentCount ?? 0) - 1),
              };
            }
            if (f.id === folderId) {
              return { ...f, documentCount: (f.documentCount ?? 0) + 1 };
            }
            return f;
          })
        );
      }
      if (detailsDoc?.id === movedId) {
        setDetailsDoc((prev) => (prev ? { ...prev, folderId } : null));
      }
      broadcast({
        type: "document:updated",
        documentId: movedId,
      });
      return null;
    } catch {
      return "Network error while moving document.";
    }
  }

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
      const deletedDocId = deleteTarget.id;
      const previousFolderId = deleteTarget.folderId ?? null;
      setDocs((prev) => prev.filter((d) => d.id !== deletedDocId));
      if (previousFolderId) {
        setFolders((prev) =>
          prev.map((f) =>
            f.id === previousFolderId
              ? {
                  ...f,
                  documentCount: Math.max(0, (f.documentCount ?? 0) - 1),
                }
              : f
          )
        );
      }
      if (detailsDoc?.id === deletedDocId) {
        setDetailsDoc(null);
      }
      setDeleteTarget(null);
      broadcast({
        type: "document:deleted",
        documentId: deletedDocId,
        reason: "document_deleted",
      });
    } catch {
      setDeleteError("Network error while deleting document.");
    } finally {
      setDeleting(false);
    }
  }

  const activeTypeLabel =
    TYPE_FILTER_OPTIONS.find((opt) => opt.value === typeFilter)?.label ??
    "All file types";
  const activeSortLabel =
    SORT_OPTIONS.find((opt) => opt.value === sortBy)?.label ??
    "Recently uploaded";
  const hasFilters = search.trim().length > 0 || typeFilter !== "all";
  const showFoldersSection =
    loading || activeFolderId === null || visibleFolders.length > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Documents"
        subtitle="Organize, manage and access your files."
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-[230px]">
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
              placeholder="Search documents"
              className="tv-input h-9 min-h-[36px] bg-white pl-9 pr-3 text-[13px]"
            />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Filter by file type"
                className="tv-btn-secondary h-9 min-h-[36px] gap-2 px-3 text-[13px]"
              >
                <span>{activeTypeLabel}</span>
                <ChevronDown
                  size={14}
                  strokeWidth={1.75}
                  className="text-[#667085]"
                  aria-hidden="true"
                />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-48">
              <DropdownMenuLabel className="text-[11px] font-semibold text-[#98A2B3] uppercase">
                File type
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {TYPE_FILTER_OPTIONS.map((opt) => (
                <DropdownMenuItem
                  key={opt.value}
                  onClick={() => setTypeFilter(opt.value)}
                  className="justify-between"
                >
                  <span>{opt.label}</span>
                  {typeFilter === opt.value && (
                    <Check size={14} className="text-[#2B2644]" />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Sort documents"
                className="tv-btn-secondary h-9 min-h-[36px] gap-2 px-3 text-[13px]"
              >
                <span>{activeSortLabel}</span>
                <ChevronDown
                  size={14}
                  strokeWidth={1.75}
                  className="text-[#667085]"
                  aria-hidden="true"
                />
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

        <div className="flex items-center justify-end gap-2.5">
          <div
            role="group"
            aria-label="Document view layout"
            className="inline-flex h-9 items-center rounded-lg border border-[#E5E7EB] bg-white p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-label="List view"
              aria-pressed={viewMode === "list"}
              className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md transition ${
                viewMode === "list"
                  ? "bg-[#ECEAF2] text-[#2B2644]"
                  : "text-[#667085] hover:text-[#111111]"
              }`}
            >
              <List size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
              aria-pressed={viewMode === "grid"}
              className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md transition ${
                viewMode === "grid"
                  ? "bg-[#ECEAF2] text-[#2B2644]"
                  : "text-[#667085] hover:text-[#111111]"
              }`}
            >
              <LayoutGrid size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setNewFolderOpen(true)}
            className="tv-btn-secondary h-9 min-h-[36px] px-3.5 text-[13px] font-medium"
          >
            <FolderPlus size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>New Folder</span>
          </button>
        </div>
      </div>

      {/* Folder Breadcrumbs (shown when inside a folder) */}
      {breadcrumbs.length > 0 && (
        <nav
          aria-label="Folder breadcrumbs"
          className="flex flex-wrap items-center gap-1.5 text-[13px] text-[#667085]"
        >
          <button
            type="button"
            onClick={() => navigateToFolder(null)}
            className="font-medium text-[#2B2644] hover:underline"
          >
            My Documents
          </button>
          {breadcrumbs.map((crumb, index) => {
            const isLast = index === breadcrumbs.length - 1;
            return (
              <span key={crumb.id} className="inline-flex items-center gap-1.5">
                <ChevronRight
                  size={14}
                  strokeWidth={1.75}
                  className="text-[#98A2B3]"
                  aria-hidden="true"
                />
                {isLast ? (
                  <span className="font-semibold text-[#111111]">
                    {crumb.name}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigateToFolder(crumb.id)}
                    className="font-medium text-[#2B2644] hover:underline"
                  >
                    {crumb.name}
                  </button>
                )}
              </span>
            );
          })}
        </nav>
      )}

      {/* Folders Section */}
      {showFoldersSection && (
        <section aria-labelledby="folders-heading" className="space-y-3">
          <h2
            id="folders-heading"
            className="text-[15px] font-semibold text-[#111111]"
          >
            Folders
          </h2>

          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="h-[118px] animate-pulse rounded-2xl border border-[#E5E7EB] bg-white"
                />
              ))}
            </div>
          ) : visibleFolders.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-5 py-4 text-[13px] text-[#667085]">
              <div className="flex items-center gap-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECEAF2] text-[#4E466E]">
                  <Folder size={17} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div>
                  <p className="font-medium text-[#111111]">
                    {search.trim()
                      ? "No matching folders"
                      : "No folders created yet"}
                  </p>
                  <p className="text-[12px] text-[#667085]">
                    {search.trim()
                      ? "Try adjusting your search query."
                      : "Create a folder to organize documents by category."}
                  </p>
                </div>
              </div>
              {!search.trim() && (
                <button
                  type="button"
                  onClick={() => setNewFolderOpen(true)}
                  className="tv-btn-secondary h-8 min-h-[32px] px-3 text-[12px]"
                >
                  <FolderPlus size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>New Folder</span>
                </button>
              )}
            </div>
          ) : viewMode === "list" ? (
            <FolderTable
              folders={visibleFolders}
              onOpen={(f) => navigateToFolder(f.id)}
              onRename={(f) => setRenameFolderTarget(f)}
              onDelete={(f) => {
                setDeleteFolderError(null);
                setDeleteFolderTarget(f);
              }}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {visibleFolders.map((folder) => (
                <FolderCard
                  key={folder.id}
                  folder={folder}
                  onOpen={(f) => navigateToFolder(f.id)}
                  onRename={(f) => setRenameFolderTarget(f)}
                  onDelete={(f) => {
                    setDeleteFolderError(null);
                    setDeleteFolderTarget(f);
                  }}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Files Section */}
      <section aria-labelledby="files-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <h2
              id="files-heading"
              className="text-[15px] font-semibold text-[#111111]"
            >
              Files
            </h2>
            {filteredDocs.length > 0 && (
              <span className="tabular-nums rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[12px] font-medium text-[#667085]">
                {filteredDocs.length}
              </span>
            )}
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
        ) : scopedDocs.length === 0 && !hasFilters ? (
          <EmptyState
            icon={Folder}
            title={
              currentFolder
                ? `No files in "${currentFolder.name}"`
                : "Your vault is empty"
            }
            description="Upload a document to get started."
            className="py-14"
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
            onMoveToFolder={(doc) => setMoveDocTarget(doc)}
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
            onMoveToFolder={(doc) => setMoveDocTarget(doc)}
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
        defaultFolderId={activeFolderId}
        folders={folders}
        onClose={() => setUploadOpen(false)}
        onUploaded={() => void loadVault()}
      />

      <FolderNameDialog
        open={newFolderOpen}
        mode="create"
        parentFolderName={currentFolder?.name ?? null}
        onClose={() => setNewFolderOpen(false)}
        onSubmit={handleCreateFolder}
      />

      <FolderNameDialog
        open={Boolean(renameFolderTarget)}
        mode="rename"
        initialName={renameFolderTarget?.name ?? ""}
        onClose={() => setRenameFolderTarget(null)}
        onSubmit={handleRenameFolder}
      />

      <MoveToFolderDialog
        open={Boolean(moveDocTarget)}
        documentTitle={moveDocTarget?.title}
        currentFolderId={moveDocTarget?.folderId ?? null}
        folders={folders}
        onClose={() => setMoveDocTarget(null)}
        onMove={handleMoveDocument}
      />

      <ShareModal
        open={Boolean(shareDoc)}
        documentId={shareDoc?.id ?? null}
        documentTitle={shareDoc?.title}
        onClose={() => setShareDoc(null)}
        onChanged={() => void loadVault()}
      />

      <DocumentDetailsDrawer
        doc={detailsDoc}
        folderName={
          detailsDoc?.folderId
            ? folderMap.get(detailsDoc.folderId)?.name ?? null
            : null
        }
        onClose={() => setDetailsDoc(null)}
        onShare={(doc) => setShareDoc(doc)}
        onMoveToFolder={(doc) => setMoveDocTarget(doc)}
        onDelete={(doc) => {
          setDeleteError(null);
          setDeleteTarget(doc);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteFolderTarget)}
        title="Delete this folder?"
        itemName={deleteFolderTarget?.name}
        description={
          deleteFolderTarget?.parentId
            ? "Documents and subfolders inside this folder will be moved to its parent folder and will not be deleted."
            : "Documents and subfolders inside this folder will be moved to Vault Root and will not be deleted."
        }
        confirmLabel="Delete folder"
        destructive
        loading={deletingFolder}
        error={deleteFolderError}
        onConfirm={handleConfirmDeleteFolder}
        onCancel={() => {
          if (!deletingFolder) {
            setDeleteFolderError(null);
            setDeleteFolderTarget(null);
          }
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
