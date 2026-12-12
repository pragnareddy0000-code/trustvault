"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  ExternalLink,
  Eye,
  Files,
  FolderOpen,
  HardDrive,
  KeyRound,
  LogIn,
  MoreHorizontal,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  UsersRound,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { FileUploadDialog } from "@/components/FileUploadDialog";
import { ShareModal } from "@/components/ShareModal";
import { useLiveSync } from "@/components/RealtimeProvider";
import type { AccountStats, SafeActivityItem } from "@/lib/profile/service";
import { formatFileTypeLabel } from "@/lib/upload/file-type-label";
import {
  formatBytes,
  formatDateShort,
  formatRelativeTime,
  getFileBadgeText,
  getFileTypeStyle,
} from "@/lib/utils/format";

export interface OverviewRecentDoc {
  id: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  activeShareCount?: number;
}

const ACTIVITY_ICONS: Record<string, LucideIcon> = {
  upload: Upload,
  download: Download,
  view: Eye,
  share: Share2,
  revoke: XCircle,
  delete: Trash2,
  password_changed: KeyRound,
  sessions_revoked: KeyRound,
  access_denied: ShieldAlert,
  login_failed: ShieldAlert,
};

function formatActivityTitle(action: string): string {
  switch (action) {
    case "upload":
      return "Document uploaded";
    case "download":
      return "Document downloaded";
    case "view":
      return "Document accessed";
    case "share":
      return "Document shared";
    case "revoke":
      return "Access revoked";
    case "delete":
      return "Document deleted";
    case "login":
      return "Account signed in";
    case "logout":
      return "Account signed out";
    case "password_changed":
      return "Password changed";
    case "sessions_revoked":
      return "Sessions revoked";
    case "access_denied":
      return "Access denied";
    default:
      return action.charAt(0).toUpperCase() + action.slice(1);
  }
}

export function OverviewCards({
  initialStats,
  initialRecentDocs,
  initialActivity,
  isAdmin,
}: {
  initialStats: AccountStats;
  initialRecentDocs: OverviewRecentDoc[];
  initialActivity: SafeActivityItem[];
  isAdmin: boolean;
}) {
  const [stats, setStats] = useState<AccountStats>(initialStats);
  const [recentDocs, setRecentDocs] =
    useState<OverviewRecentDoc[]>(initialRecentDocs);
  const [activity, setActivity] = useState<SafeActivityItem[]>(initialActivity);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [activityPage, setActivityPage] = useState(1);

  const refreshOverview = useCallback(async () => {
    try {
      const [statsRes, docsRes, actRes] = await Promise.all([
        fetch("/api/me/stats", { cache: "no-store" }),
        fetch("/api/documents?scope=owned", { cache: "no-store" }),
        fetch("/api/me/activity?limit=50", { cache: "no-store" }),
      ]);

      if (statsRes.ok) {
        const data = await statsRes.json();
        if (data.stats) setStats(data.stats as AccountStats);
      }
      if (docsRes.ok) {
        const data = await docsRes.json();
        const docs = (data.documents ?? []) as OverviewRecentDoc[];
        setRecentDocs((prev) => {
          const shareCountMap = new Map(
            prev.map((d) => [d.id, d.activeShareCount])
          );
          return docs.slice(0, 6).map((d) => ({
            ...d,
            activeShareCount: shareCountMap.get(d.id),
          }));
        });
      }
      if (actRes.ok) {
        const data = await actRes.json();
        if (Array.isArray(data.items)) {
          setActivity(data.items as SafeActivityItem[]);
        }
      }
      setNowMs(Date.now());
    } catch {
      // Ignore transient network errors during background sync
    }
  }, []);

  useLiveSync(refreshOverview, {
    eventTypes: [
      "document:created",
      "document:deleted",
      "share:created",
      "share:updated",
      "share:revoked",
      "audit:created",
    ],
  });

  const latestActivityMeta = activity[0]
    ? `${formatActivityTitle(activity[0].action)} · ${formatRelativeTime(
        activity[0].createdAt,
        nowMs
      )}`
    : "No recorded events yet";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vault Overview"
        subtitle="Manage your documents, monitor activity and stay in control of your vault."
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

      {/* Summary metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Documents"
          value={stats.ownedDocuments}
          icon={Files}
          meta="Stored in your personal vault"
          href="/dashboard/my-documents"
        />
        <StatCard
          label="Shared Documents"
          value={stats.sharedWithMe}
          icon={Share2}
          meta={`${stats.activeSharesGiven} active ${
            stats.activeSharesGiven === 1 ? "share" : "shares"
          } granted by you`}
          href="/dashboard/shared-with-me"
        />
        <StatCard
          label="Storage Used"
          value={formatBytes(stats.totalStorageBytes)}
          icon={HardDrive}
          meta="Across active uploaded files"
        />
        <StatCard
          label="Recent Activity"
          value={activity.length}
          icon={Activity}
          meta={latestActivityMeta}
          href="/dashboard/audit"
        />
      </div>

      {/* Vault Summary Panel + Quick Actions */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section
          aria-label="Vault summary"
          className="relative overflow-hidden rounded-2xl bg-[#2B2644] p-6 text-white lg:col-span-8"
        >
          <div className="relative z-10 flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div className="max-w-md space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[12px] font-medium text-white/90">
                <ShieldCheck size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>Verified Vault Active</span>
              </div>
              <h2 className="text-[22px] font-semibold tracking-[-0.02em]">
                Your digital vault
              </h2>
              <p className="text-[13px] leading-relaxed text-white/75">
                {stats.ownedDocuments}{" "}
                {stats.ownedDocuments === 1 ? "document" : "documents"} stored (
                {formatBytes(stats.totalStorageBytes)}) with{" "}
                {stats.activeSharesGiven} active{" "}
                {stats.activeSharesGiven === 1 ? "share" : "shares"} enforced
                live on every request.
              </p>
              <div className="pt-1">
                <Link
                  href="/dashboard/my-documents"
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-white px-4 text-[13px] font-semibold text-[#111111] transition hover:bg-[#ECEAF2]"
                >
                  <span>Go to My Documents</span>
                  <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
                </Link>
              </div>
            </div>

            {/* Subtle abstract vault illustration */}
            <div
              aria-hidden="true"
              className="hidden shrink-0 items-center justify-center sm:flex"
            >
              <div className="relative flex h-36 w-36 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.06]">
                <div className="flex h-24 w-24 items-center justify-center rounded-xl border border-white/20 bg-white/[0.08]">
                  <ShieldCheck
                    size={38}
                    strokeWidth={1.5}
                    className="text-white/90"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Quick Actions */}
        <section
          aria-label="Quick actions"
          className="tv-card flex flex-col justify-between p-5 lg:col-span-4"
        >
          <div>
            <h2 className="text-[15px] font-semibold text-[#111111]">
              Quick Actions
            </h2>
            <p className="mt-0.5 text-[12px] text-[#667085]">
              Common vault workflows
            </p>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-left text-[13px] font-medium text-[#111111] transition hover:border-[#2B2644]/30 hover:bg-[#ECEAF2]/60"
            >
              <span className="flex items-center gap-2.5">
                <Upload size={15} className="text-[#2B2644]" aria-hidden="true" />
                <span>Upload Document</span>
              </span>
              <ArrowRight size={14} className="text-[#98A2B3]" aria-hidden="true" />
            </button>

            <Link
              href="/dashboard/my-documents"
              className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-[13px] font-medium text-[#111111] transition hover:border-[#2B2644]/30 hover:bg-[#ECEAF2]/60"
            >
              <span className="flex items-center gap-2.5">
                <FolderOpen size={15} className="text-[#2B2644]" aria-hidden="true" />
                <span>Manage &amp; Share Files</span>
              </span>
              <ArrowRight size={14} className="text-[#98A2B3]" aria-hidden="true" />
            </Link>

            <Link
              href="/dashboard/shared-with-me"
              className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-[13px] font-medium text-[#111111] transition hover:border-[#2B2644]/30 hover:bg-[#ECEAF2]/60"
            >
              <span className="flex items-center gap-2.5">
                <UsersRound size={15} className="text-[#2B2644]" aria-hidden="true" />
                <span>Shared With Me</span>
              </span>
              <ArrowRight size={14} className="text-[#98A2B3]" aria-hidden="true" />
            </Link>

            <Link
              href="/dashboard/audit"
              className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-[13px] font-medium text-[#111111] transition hover:border-[#2B2644]/30 hover:bg-[#ECEAF2]/60"
            >
              <span className="flex items-center gap-2.5">
                <ClipboardList size={15} className="text-[#2B2644]" aria-hidden="true" />
                <span>
                  {isAdmin ? "Inspect Global Audit Logs" : "View Audit Logs"}
                </span>
              </span>
              <ArrowRight size={14} className="text-[#98A2B3]" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>

      {/* Recent Documents & Recent Activity */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Recent Documents Table */}
        <section
          aria-label="Recent documents"
          className="tv-card overflow-hidden xl:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#111111]">
                Recent Documents
              </h2>
              <p className="mt-0.5 text-[12px] text-[#667085]">
                Latest files stored in your vault
              </p>
            </div>
            <Link
              href="/dashboard/my-documents"
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2B2644] transition hover:underline"
            >
              <span>View all documents</span>
              <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>

          {recentDocs.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title="No documents uploaded yet"
              description="Upload your first confidential document to store it privately and control who can view or download it."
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
              className="rounded-none border-0"
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-[13px]">
                <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[12px] font-medium text-[#667085]">
                  <tr>
                    <th scope="col" className="px-5 py-3">
                      File Name
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Type
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Size
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Uploaded
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Sharing
                    </th>
                    <th scope="col" className="px-5 py-3 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {recentDocs.map((doc) => {
                    const typeStyle = getFileTypeStyle(
                      doc.mimeType,
                      doc.originalFilename
                    );
                    const badgeText = getFileBadgeText(
                      doc.mimeType,
                      doc.originalFilename
                    );
                    const shareCount = doc.activeShareCount;
                    return (
                      <tr
                        key={doc.id}
                        className="transition-colors hover:bg-[#F9FAFB]"
                      >
                        <td className="max-w-[240px] px-5 py-3.5">
                          <Link
                            href={`/dashboard/documents/${doc.id}`}
                            className="flex items-center gap-3 group"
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
                          {formatDateShort(doc.createdAt)}
                        </td>
                        <td className="px-4 py-3.5">
                          {typeof shareCount === "number" ? (
                            shareCount > 0 ? (
                              <StatusBadge
                                label={`${shareCount} ${
                                  shareCount === 1 ? "share" : "shares"
                                }`}
                                tone="accent"
                              />
                            ) : (
                              <StatusBadge label="Private" tone="neutral" />
                            )
                          ) : (
                            <StatusBadge label="Owned" tone="neutral" />
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label={`Actions for ${doc.title}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] transition hover:bg-[#F3F4F6] hover:text-[#111111]"
                              >
                                <MoreHorizontal
                                  size={16}
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem asChild>
                                <Link href={`/dashboard/documents/${doc.id}`}>
                                  <Eye size={14} strokeWidth={1.75} />
                                  <span>Preview &amp; Details</span>
                                </Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild>
                                <a href={`/api/documents/${doc.id}/download`}>
                                  <Download size={14} strokeWidth={1.75} />
                                  <span>Download</span>
                                </a>
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() =>
                                  setShareTarget({ id: doc.id, title: doc.title })
                                }
                              >
                                <Share2 size={14} strokeWidth={1.75} />
                                <span>Manage Sharing</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild>
                                <Link
                                  href={`/dashboard/audit?documentId=${encodeURIComponent(doc.id)}`}
                                >
                                  <ExternalLink size={14} strokeWidth={1.75} />
                                  <span>Document Audit Log</span>
                                </Link>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent Activity */}
        <section
          aria-label="Recent activity"
          className="tv-card flex flex-col xl:col-span-4"
        >
          <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#111111]">
                Recent Activity
              </h2>
              <p className="mt-0.5 text-[12px] text-[#667085]">
                Latest recorded events
              </p>
            </div>
            <Link
              href="/dashboard/audit"
              className="text-[12px] font-semibold text-[#2B2644] hover:underline"
            >
              View logs
            </Link>
          </div>

          <div className="flex flex-1 flex-col justify-between p-5">
            {activity.length === 0 ? (
              <div className="flex h-full min-h-[180px] flex-col items-center justify-center text-center">
                <Activity
                  size={20}
                  strokeWidth={1.75}
                  className="text-[#98A2B3]"
                  aria-hidden="true"
                />
                <p className="mt-2 text-[13px] font-medium text-[#111111]">
                  No activity recorded yet
                </p>
                <p className="mt-1 text-[12px] text-[#667085]">
                  Events will appear here as you upload, view, or share files.
                </p>
              </div>
            ) : (
              (() => {
                const activityTotalPages = Math.max(
                  1,
                  Math.ceil(activity.length / 10)
                );
                const safeActivityPage = Math.min(
                  activityPage,
                  activityTotalPages
                );
                const activityStart = (safeActivityPage - 1) * 10;
                const pagedActivity = activity.slice(
                  activityStart,
                  activityStart + 10
                );
                return (
                  <>
                    <ul className="space-y-4">
                      {pagedActivity.map((item, idx) => {
                        const Icon = ACTIVITY_ICONS[item.action] ?? LogIn;
                        return (
                          <li
                            key={`${item.action}-${item.createdAt}-${activityStart + idx}`}
                            className="flex items-start gap-3"
                          >
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#F9FAFB] text-[#2B2644]">
                              <Icon
                                size={14}
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-[13px] font-medium text-[#111111]">
                                  {formatActivityTitle(item.action)}
                                </span>
                                <time
                                  dateTime={item.createdAt}
                                  className="tabular-nums shrink-0 text-[11px] text-[#98A2B3]"
                                >
                                  {formatRelativeTime(item.createdAt, nowMs)}
                                </time>
                              </div>
                              {item.documentTitle && (
                                <p className="truncate text-[12px] font-medium text-[#2B2644]">
                                  {item.documentTitle}
                                </p>
                              )}
                              <p className="text-[12px] text-[#667085]">
                                {item.summary}
                              </p>
                            </div>
                          </li>
                        );
                      })}
                    </ul>

                    {activityTotalPages > 1 && (
                      <div className="mt-4 flex items-center justify-between border-t border-[#E5E7EB] pt-3 text-[12px] text-[#667085]">
                        <span className="tabular-nums">
                          Page {safeActivityPage} of {activityTotalPages}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={safeActivityPage <= 1}
                            onClick={() =>
                              setActivityPage((prev) => Math.max(1, prev - 1))
                            }
                            aria-label="Previous recent activity page"
                            className="tv-btn-secondary min-h-[28px] px-2 py-1 text-[11px]"
                          >
                            <ChevronLeft
                              size={13}
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            disabled={safeActivityPage >= activityTotalPages}
                            onClick={() =>
                              setActivityPage((prev) =>
                                Math.min(activityTotalPages, prev + 1)
                              )
                            }
                            aria-label="Next recent activity page"
                            className="tv-btn-secondary min-h-[28px] px-2 py-1 text-[11px]"
                          >
                            <ChevronRight
                              size={13}
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()
            )}
          </div>
        </section>
      </div>

      <FileUploadDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={() => void refreshOverview()}
      />

      <ShareModal
        open={Boolean(shareTarget)}
        documentId={shareTarget?.id ?? null}
        documentTitle={shareTarget?.title}
        onClose={() => setShareTarget(null)}
        onChanged={() => void refreshOverview()}
      />
    </div>
  );
}
