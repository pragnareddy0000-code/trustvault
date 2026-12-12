"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  Eye,
  FileText,
  KeyRound,
  LogIn,
  LogOut,
  Share2,
  ShieldAlert,
  Trash2,
  Upload,
  UserRound,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  EventsByTypeDonut,
  KpiSparkCard,
  WideAlertsAreaChart,
} from "@/components/AuditCharts";
import { AuditTable, type UnifiedAuditRow } from "@/components/AuditTable";
import type {
  AuditSummaryRange,
  AuditSummaryResult,
} from "@/lib/audit/summary";
import { formatDateTime } from "@/lib/utils/format";
import {
  AuditIntegrityHeader,
  AuditToolbar,
  RepairChainDialog,
} from "./AuditTrailControls";
import {
  exportAuditRowsCsv,
  useAuditTrailData,
  type OwnedDocOption,
} from "./useAuditTrailData";

const ACTIVITY_PER_PAGE = 10;

const EMPTY_BY_TYPE = {
  view: 0,
  download: 0,
  share: 0,
  revoke: 0,
  upload: 0,
  login: 0,
  denied: 0,
};

function buildAuditEndpoint(isAdmin: boolean, selectedDocId: string): string {
  if (isAdmin) {
    return selectedDocId
      ? `/api/audit?documentId=${encodeURIComponent(selectedDocId)}`
      : "/api/audit";
  }
  return selectedDocId
    ? `/api/documents/${encodeURIComponent(selectedDocId)}/audit`
    : "/api/audit/mine";
}

function AuditOverviewCharts({
  summary,
  summaryLoading,
  range,
  showChartTable,
}: {
  summary: AuditSummaryResult | null;
  summaryLoading: boolean;
  range: AuditSummaryRange;
  showChartTable: boolean;
}) {
  const series = summary?.dailySeries ?? [];
  const allowedTotal = summary?.totals.allowed ?? 0;
  const protectedDocs = summary?.totals.protectedDocuments ?? 0;
  const activeShares = summary?.totals.activeShares ?? 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <KpiSparkCard
          label="Authorized"
          value={allowedTotal}
          sublabel={`Allowed actions in last ${range}`}
          series={series}
          valueKey="allowed"
          calloutCaption="allowed"
          loading={summaryLoading}
        />

        <KpiSparkCard
          label="Protected"
          value={protectedDocs}
          sublabel={`${activeShares} active shares enforced`}
          series={series}
          valueKey="allowed"
          calloutCaption="events"
          loading={summaryLoading}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <WideAlertsAreaChart
            title="Alerts"
            series={series}
            valueKey="denied"
            loading={summaryLoading}
            showTable={showChartTable}
          />
        </div>
        <div>
          <EventsByTypeDonut
            byType={summary?.byType ?? EMPTY_BY_TYPE}
            loading={summaryLoading}
          />
        </div>
      </div>
    </div>
  );
}

const TIMELINE_ICONS: Record<string, LucideIcon> = {
  upload: Upload,
  download: Download,
  view: Eye,
  share: Share2,
  revoke: XCircle,
  delete: Trash2,
  login: LogIn,
  logout: LogOut,
  password_changed: KeyRound,
  sessions_revoked: KeyRound,
  access_denied: ShieldAlert,
  login_failed: ShieldAlert,
};

function getDateGroupLabel(iso: string): "Today" | "Yesterday" | "Earlier" {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Earlier";
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const ts = date.getTime();
  if (ts >= startOfToday) return "Today";
  if (ts >= startOfYesterday) return "Yesterday";
  return "Earlier";
}

function RecentActivityTimeline({ rows }: { rows: UnifiedAuditRow[] }) {
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(rows.length / ACTIVITY_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * ACTIVITY_PER_PAGE;
  const pagedRows = useMemo(
    () => rows.slice(startIndex, startIndex + ACTIVITY_PER_PAGE),
    [rows, startIndex]
  );

  const grouped = useMemo(() => {
    const groups: Record<"Today" | "Yesterday" | "Earlier", UnifiedAuditRow[]> =
      {
        Today: [],
        Yesterday: [],
        Earlier: [],
      };
    for (const row of pagedRows) {
      groups[getDateGroupLabel(row.timestamp)].push(row);
    }
    return groups;
  }, [pagedRows]);

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Activity}
        title="No activity recorded"
        description="Activity will appear here as events are recorded in your vault."
      />
    );
  }

  const orderedGroups: Array<"Today" | "Yesterday" | "Earlier"> = [
    "Today",
    "Yesterday",
    "Earlier",
  ];

  return (
    <div className="tv-card overflow-hidden">
      <div className="space-y-8 p-6">
        {orderedGroups.map((groupName) => {
          const items = grouped[groupName];
          if (items.length === 0) return null;

          return (
            <section key={groupName} aria-label={`${groupName} activity`}>
              <div className="mb-4 flex items-center gap-2.5">
                <h2 className="text-[13px] font-semibold tracking-wide text-[#2B2644] uppercase">
                  {groupName}
                </h2>
                <span className="tabular-nums rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 text-[11px] font-medium text-[#667085]">
                  {items.length}
                </span>
              </div>

              <div className="relative space-y-5 pl-6 before:absolute before:top-2 before:bottom-2 before:left-[15px] before:w-px before:bg-[#E5E7EB]">
                {items.map((item) => {
                  const Icon = TIMELINE_ICONS[item.actionCode] ?? Activity;
                  const statusTone =
                    item.status === "Allowed"
                      ? "success"
                      : item.status === "Denied"
                        ? "error"
                        : "warning";

                  return (
                    <div
                      key={item.key}
                      className="relative flex items-start gap-4"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute -left-6 flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#2B2644]"
                      >
                        <Icon size={14} strokeWidth={1.75} />
                      </span>

                      <div className="min-w-0 flex-1 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[13px] font-semibold text-[#111111]">
                              {item.actionLabel}
                            </span>
                            <StatusBadge
                              label={
                                item.status === "Allowed"
                                  ? "Success"
                                  : item.status
                              }
                              tone={statusTone}
                            />
                          </div>
                          <time
                            dateTime={item.timestamp}
                            className="tabular-nums text-[12px] text-[#98A2B3]"
                          >
                            {formatDateTime(item.timestamp)}
                          </time>
                        </div>

                        <p className="mt-1 text-[13px] text-[#667085]">
                          <span className="font-medium text-[#111111]">
                            {item.item}
                          </span>{" "}
                          · User: {item.user}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] px-6 py-3 text-[12px] text-[#667085]">
        <span className="tabular-nums">
          Showing {startIndex + 1}–
          {Math.min(startIndex + ACTIVITY_PER_PAGE, rows.length)} of{" "}
          {rows.length}
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            className="tv-btn-secondary min-h-[32px] px-2.5 py-1 text-[12px]"
          >
            <ChevronLeft size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Previous</span>
          </button>

          <span className="tabular-nums px-1.5 font-medium text-[#111111]">
            Page {safePage} of {totalPages}
          </span>

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
            className="tv-btn-secondary min-h-[32px] px-2.5 py-1 text-[12px]"
          >
            <span>Next</span>
            <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function AuditTrailView({
  isAdmin,
  currentUserEmail,
  ownedDocs,
  initialDocumentId,
  initialRange = "30d",
}: {
  isAdmin: boolean;
  currentUserEmail?: string;
  ownedDocs: OwnedDocOption[];
  initialDocumentId?: string;
  initialRange?: AuditSummaryRange;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [primaryView, setPrimaryView] = useState<"logs" | "activity">("logs");
  const [selectedDocId, setSelectedDocId] = useState<string>(
    initialDocumentId || ""
  );
  const [range, setRange] = useState<AuditSummaryRange>(initialRange);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCharts, setShowCharts] = useState(false);
  const [showChartTable, setShowChartTable] = useState(false);
  const [visibleRows, setVisibleRows] = useState<UnifiedAuditRow[]>([]);
  const [allRows, setAllRows] = useState<UnifiedAuditRow[]>([]);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const data = useAuditTrailData({
    isAdmin,
    ownedDocs,
    range,
    selectedDocId,
  });

  const syncUrlParams = useCallback(
    (nextRange: AuditSummaryRange, nextDoc: string) => {
      const params = new URLSearchParams(searchParams?.toString() ?? "");
      params.delete("tab");
      params.set("range", nextRange);
      if (nextDoc) params.set("documentId", nextDoc);
      else params.delete("documentId");
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const endpoint = buildAuditEndpoint(isAdmin, selectedDocId);
  const brokenSeq =
    data.verifyResult && !data.verifyResult.ok
      ? data.verifyResult.brokenSeq
      : null;
  const showRepairDialog =
    data.repairConfirmOpen &&
    data.verifyResult !== null &&
    !data.verifyResult.ok;

  const byType = data.summary?.byType ?? EMPTY_BY_TYPE;
  const totalEventsCount =
    (data.summary?.totals.allowed ?? 0) + (data.summary?.totals.denied ?? 0);
  const documentEventsCount = byType.view + byType.download + byType.upload;
  const accountEventsCount = byType.login + byType.denied;
  const sharingEventsCount = byType.share + byType.revoke;

  return (
    <div className="space-y-6">
      <AuditIntegrityHeader
        isAdmin={isAdmin}
        verifyResult={data.verifyResult}
        verifying={data.verifying}
        repairing={data.repairing}
        onVerify={() => void data.handleVerify()}
        onOpenRepair={() => {
          data.setRepairError(null);
          data.setRepairConfirmOpen(true);
        }}
      />

      {/* Audit Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Events"
          value={data.summaryLoading ? "—" : totalEventsCount}
          icon={ClipboardList}
          meta={`Recorded in last ${range}`}
        />
        <StatCard
          label="Document Events"
          value={data.summaryLoading ? "—" : documentEventsCount}
          icon={FileText}
          meta="Uploads, previews, downloads"
        />
        <StatCard
          label="Account Events"
          value={data.summaryLoading ? "—" : accountEventsCount}
          icon={UserRound}
          meta={`${byType.denied} denied attempts`}
        />
        <StatCard
          label="Sharing Events"
          value={data.summaryLoading ? "—" : sharingEventsCount}
          icon={Share2}
          meta={`${data.summary?.totals.activeShares ?? 0} active shares`}
        />
      </div>

      {/* Primary View Switcher: Recent Logs | Recent Activity */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB]">
        <div
          role="tablist"
          aria-label="Audit views"
          className="flex items-center gap-6"
        >
          <button
            type="button"
            role="tab"
            id="tab-recent-logs"
            aria-selected={primaryView === "logs"}
            aria-controls="panel-recent-logs"
            onClick={() => setPrimaryView("logs")}
            className={`relative pb-3 text-[14px] font-semibold transition ${
              primaryView === "logs"
                ? "text-[#2B2644] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#2B2644]"
                : "text-[#667085] hover:text-[#111111]"
            }`}
          >
            Recent Logs
          </button>

          <button
            type="button"
            role="tab"
            id="tab-recent-activity"
            aria-selected={primaryView === "activity"}
            aria-controls="panel-recent-activity"
            onClick={() => setPrimaryView("activity")}
            className={`relative pb-3 text-[14px] font-semibold transition ${
              primaryView === "activity"
                ? "text-[#2B2644] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#2B2644]"
                : "text-[#667085] hover:text-[#111111]"
            }`}
          >
            Recent Activity
          </button>
        </div>
      </div>

      {primaryView === "logs" && (
        <div
          role="tabpanel"
          id="panel-recent-logs"
          aria-labelledby="tab-recent-logs"
          className="space-y-5"
        >
          <AuditToolbar
            isAdmin={isAdmin}
            docs={data.docs}
            selectedDocId={selectedDocId}
            range={range}
            canExport={visibleRows.length > 0}
            showCharts={showCharts}
            showChartTable={showChartTable}
            onSelectDoc={(next) => {
              setSelectedDocId(next);
              syncUrlParams(range, next);
            }}
            onSelectRange={(nextRange) => {
              setRange(nextRange);
              syncUrlParams(nextRange, selectedDocId);
            }}
            onToggleCharts={() => setShowCharts((prev) => !prev)}
            onToggleChartTable={() => setShowChartTable((prev) => !prev)}
            onFocusSearch={() => searchInputRef.current?.focus()}
            onExportCsv={() => exportAuditRowsCsv(visibleRows, range)}
          />

          {showCharts && (
            <AuditOverviewCharts
              summary={data.summary}
              summaryLoading={data.summaryLoading}
              range={range}
              showChartTable={showChartTable}
            />
          )}
        </div>
      )}

      {primaryView === "activity" && (
        <div
          role="tabpanel"
          id="panel-recent-activity"
          aria-labelledby="tab-recent-activity"
        >
          <RecentActivityTimeline rows={allRows} />
        </div>
      )}

      <AuditTable
        endpoint={endpoint}
        documentId={selectedDocId || undefined}
        enableRealtime
        isAdmin={isAdmin}
        currentUserEmail={currentUserEmail}
        activeTab="all"
        brokenSeq={brokenSeq}
        refreshKey={data.tableRefreshKey}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchInputRef={searchInputRef}
        onFilteredRowsChange={setVisibleRows}
        onAllRowsChange={setAllRows}
        showTableSection={primaryView === "logs"}
        showSessionSection={primaryView === "logs"}
      />

      {showRepairDialog && data.verifyResult && (
        <RepairChainDialog
          verifyResult={data.verifyResult}
          repairing={data.repairing}
          repairError={data.repairError}
          onCancel={() => data.setRepairConfirmOpen(false)}
          onConfirm={() => void data.handleRepair()}
        />
      )}
    </div>
  );
}
