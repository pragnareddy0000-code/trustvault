"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "@neon/realtime-react";
import type { SealedLiveQuery } from "@neon/realtime/client";
import {
  ArrowUpDown,
  Check,
  Clock,
  Download,
  ExternalLink,
  Files,
  LayoutGrid,
  List,
  Search,
  UsersRound,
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
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import {
  StatusBadge,
  getPermissionBadgeInfo,
} from "@/components/ui/StatusBadge";
import {
  DocumentGrid,
  DocumentTable,
  type DocumentListItem,
} from "@/components/DocumentTable";
import {
  useLiveSync,
  useRealtimeEnabled,
} from "@/components/RealtimeProvider";
import { formatFileTypeLabel } from "@/lib/upload/file-type-label";
import {
  formatBytes,
  formatDateTime,
  getFileCategory,
  type FileCategory,
} from "@/lib/utils/format";

interface LiveSharedRow {
  shareId: string;
  documentId: string;
  expiresAt?: string | null;
}

const MAX_EXPIRY_TIMERS = 20;
const MAX_TIMEOUT_MS = 2_147_483_647;

type SharedSortKey =
  | "shared_newest"
  | "shared_oldest"
  | "name_asc"
  | "name_desc"
  | "size_desc";

const SORT_OPTIONS: Array<{ value: SharedSortKey; label: string }> = [
  { value: "shared_newest", label: "Recently shared" },
  { value: "shared_oldest", label: "Oldest shared" },
  { value: "name_asc", label: "Name A–Z" },
  { value: "name_desc", label: "Name Z–A" },
  { value: "size_desc", label: "File size (largest)" },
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

function NeonSharedPing({
  sealedQuery,
  refreshQuery,
  onChange,
  onError,
}: {
  sealedQuery: SealedLiveQuery<LiveSharedRow>;
  refreshQuery: () => Promise<SealedLiveQuery<LiveSharedRow>>;
  onChange: () => void;
  onError: () => void;
}) {
  const { data, status } = useLiveQuery(sealedQuery, { refreshQuery });

  useEffect(() => {
    if (status === "error") onError();
  }, [status, onError]);

  useEffect(() => {
    if (data) onChange();
  }, [data, onChange]);

  return null;
}

function NeonSharedListener({ onChange }: { onChange: () => void }) {
  const [failed, setFailed] = useState(false);
  const [sealedQuery, setSealedQuery] =
    useState<SealedLiveQuery<LiveSharedRow> | null>(null);

  const requestSealedQuery = useCallback(async () => {
    const res = await fetch("/api/realtime/shared", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ limit: 50 }),
    });
    if (!res.ok) throw new Error("Failed to seal shared-with-me query");
    const data = await res.json();
    if (!data?.sealedQuery) throw new Error("Missing sealedQuery in response");
    return data.sealedQuery as SealedLiveQuery<LiveSharedRow>;
  }, []);

  useEffect(() => {
    if (failed) return;
    let active = true;
    requestSealedQuery()
      .then((q) => {
        if (active) setSealedQuery(q);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [failed, requestSealedQuery]);

  const handleError = useCallback(() => setFailed(true), []);

  if (failed || !sealedQuery) return null;

  return (
    <NeonSharedPing
      sealedQuery={sealedQuery}
      refreshQuery={requestSealedQuery}
      onChange={onChange}
      onError={handleError}
    />
  );
}

function SharedDetailsDrawer({
  doc,
  onClose,
}: {
  doc: DocumentListItem | null;
  onClose: () => void;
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

  const permInfo = getPermissionBadgeInfo(doc.permission);
  const canDownload = doc.permission === "download";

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
        aria-labelledby="shared-details-title"
        className="flex h-full w-full max-w-md flex-col justify-between border-l border-[#E5E7EB] bg-white p-6 shadow-2xl"
      >
        <div className="space-y-6 overflow-y-auto">
          <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-wide text-[#2B2644] uppercase">
                Shared Document Details
              </p>
              <h2
                id="shared-details-title"
                className="mt-1 break-words text-[18px] font-semibold text-[#111111]"
              >
                {doc.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close shared document details"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F5F5] hover:text-[#111111]"
            >
              <X size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <dl className="space-y-4 text-[13px]">
            <div>
              <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                Document Name
              </dt>
              <dd className="mt-0.5 break-all font-medium text-[#111111]">
                {doc.originalFilename}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                Owner
              </dt>
              <dd className="mt-0.5 text-[#111111]">
                {doc.ownerEmail || "—"}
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
                {formatBytes(doc.sizeBytes)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                Date Shared
              </dt>
              <dd className="tabular-nums mt-0.5 text-[#111111]">
                {formatDateTime(doc.sharedAt ?? doc.createdAt)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                Access Permission
              </dt>
              <dd className="mt-1">
                <StatusBadge label={permInfo.label} tone={permInfo.tone} />
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                Expiration
              </dt>
              <dd className="tabular-nums mt-0.5 text-[#111111]">
                {doc.expiresAt ? formatDateTime(doc.expiresAt) : "No expiration"}
              </dd>
            </div>
          </dl>
        </div>

        <div className="flex flex-wrap gap-2.5 border-t border-[#E5E7EB] pt-4">
          <Link
            href={`/dashboard/documents/${doc.id}`}
            className="tv-btn-primary flex-1"
          >
            <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Open Document</span>
          </Link>
          {canDownload && (
            <a
              href={`/api/documents/${doc.id}/download`}
              className="tv-btn-secondary"
            >
              <Download size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Download</span>
            </a>
          )}
        </div>
      </aside>
    </div>
  );
}

export default function SharedWithMePage() {
  const realtimeConfigured = useRealtimeEnabled();
  const [docs, setDocs] = useState<DocumentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | FileCategory>("all");
  const [permFilter, setPermFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SharedSortKey>("shared_newest");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [detailsDoc, setDetailsDoc] = useState<DocumentListItem | null>(null);

  const fetchShared = useCallback(async () => {
    try {
      const res = await fetch("/api/documents?scope=shared", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setDocs(data.documents ?? []);
        setNowMs(Date.now());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchShared();
  }, [fetchShared]);

  useLiveSync(fetchShared, {
    eventTypes: [
      "share:created",
      "share:updated",
      "share:revoked",
      "document:deleted",
    ],
  });

  useEffect(() => {
    const now = Date.now();
    const upcoming = docs
      .map((d) => ({
        id: d.id,
        ms: d.expiresAt ? new Date(d.expiresAt).getTime() : NaN,
      }))
      .filter((entry) => !Number.isNaN(entry.ms) && entry.ms > now)
      .sort((a, b) => a.ms - b.ms)
      .slice(0, MAX_EXPIRY_TIMERS);

    const timers: ReturnType<typeof setTimeout>[] = [];
    for (const entry of upcoming) {
      const delay = entry.ms - now;
      if (delay <= MAX_TIMEOUT_MS) {
        timers.push(
          setTimeout(() => {
            setNowMs(Date.now());
            void fetchShared();
          }, delay + 50)
        );
      }
    }

    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [docs, fetchShared]);

  const visibleDocs = useMemo(
    () =>
      docs.filter((doc) => {
        if (!doc.expiresAt) return true;
        return new Date(doc.expiresAt).getTime() > nowMs;
      }),
    [docs, nowMs]
  );

  const uniqueSharersCount = useMemo(() => {
    const set = new Set<string>();
    for (const doc of visibleDocs) {
      if (doc.ownerEmail) set.add(doc.ownerEmail);
    }
    return set.size;
  }, [visibleDocs]);

  const recentlySharedCount = useMemo(() => {
    const weekAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
    return visibleDocs.filter((doc) => {
      const dateStr = doc.sharedAt ?? doc.createdAt;
      return new Date(dateStr).getTime() >= weekAgo;
    }).length;
  }, [visibleDocs, nowMs]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = visibleDocs.filter((doc) => {
      if (typeFilter !== "all") {
        if (getFileCategory(doc.mimeType, doc.originalFilename) !== typeFilter) {
          return false;
        }
      }
      if (permFilter !== "all" && doc.permission !== permFilter) {
        return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.originalFilename.toLowerCase().includes(q) ||
        (doc.ownerEmail ?? "").toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case "shared_oldest":
          return (
            new Date(a.sharedAt ?? a.createdAt).getTime() -
            new Date(b.sharedAt ?? b.createdAt).getTime()
          );
        case "name_asc":
          return a.title.localeCompare(b.title);
        case "name_desc":
          return b.title.localeCompare(a.title);
        case "size_desc":
          return b.sizeBytes - a.sizeBytes;
        case "shared_newest":
        default:
          return (
            new Date(b.sharedAt ?? b.createdAt).getTime() -
            new Date(a.sharedAt ?? a.createdAt).getTime()
          );
      }
    });
  }, [visibleDocs, search, typeFilter, permFilter, sortBy]);

  const activeSortLabel =
    SORT_OPTIONS.find((opt) => opt.value === sortBy)?.label ?? "Sort";
  const hasFilters =
    search.trim().length > 0 || typeFilter !== "all" || permFilter !== "all";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shared With Me"
        subtitle="Access documents that others have shared with you."
      />

      {realtimeConfigured && <NeonSharedListener onChange={fetchShared} />}

      {/* Summary metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Shared Files"
          value={visibleDocs.length}
          icon={Files}
          meta="Active grants currently available"
        />
        <StatCard
          label="Shared By"
          value={uniqueSharersCount}
          icon={UsersRound}
          meta={
            uniqueSharersCount === 1
              ? "1 document owner"
              : `${uniqueSharersCount} document owners`
          }
        />
        <StatCard
          label="Recently Shared"
          value={recentlySharedCount}
          icon={Clock}
          meta="Granted in the last 7 days"
        />
      </div>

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
            <label htmlFor="shared-docs-search" className="sr-only">
              Search shared documents
            </label>
            <input
              id="shared-docs-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by document or owner..."
              className="tv-input pl-9"
            />
          </div>

          <label htmlFor="shared-type-filter" className="sr-only">
            Filter by file type
          </label>
          <select
            id="shared-type-filter"
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as "all" | FileCategory)
            }
            className="tv-input w-auto min-w-[130px]"
          >
            {TYPE_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <label htmlFor="shared-perm-filter" className="sr-only">
            Filter by permission
          </label>
          <select
            id="shared-perm-filter"
            value={permFilter}
            onChange={(e) => setPermFilter(e.target.value)}
            className="tv-input w-auto min-w-[155px]"
          >
            <option value="all">All permissions</option>
            <option value="view">View Only</option>
            <option value="view_once">View Once</option>
            <option value="download">Download Allowed</option>
          </select>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Sort shared documents"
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
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setTypeFilter("all");
                setPermFilter("all");
              }}
              className="text-[12px] font-medium text-[#2B2644] hover:underline"
            >
              Clear filters
            </button>
          )}
          <div
            role="group"
            aria-label="Shared document view layout"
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

      {loading ? (
        <div className="tv-card space-y-3 p-6">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-12 w-full animate-pulse rounded-xl bg-[#F3F4F6]"
            />
          ))}
        </div>
      ) : visibleDocs.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title="No shared documents yet"
          description="Documents shared with you will appear here."
        />
      ) : filteredDocs.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching documents found."
          description="Try adjusting your search query, file type, or permission filter."
          action={
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setTypeFilter("all");
                setPermFilter("all");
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
          mode="shared"
          onViewDetails={(doc) => setDetailsDoc(doc)}
        />
      ) : (
        <DocumentTable
          documents={filteredDocs}
          mode="shared"
          onViewDetails={(doc) => setDetailsDoc(doc)}
        />
      )}

      <SharedDetailsDrawer
        doc={detailsDoc}
        onClose={() => setDetailsDoc(null)}
      />
    </div>
  );
}
