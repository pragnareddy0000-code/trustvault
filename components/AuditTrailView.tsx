"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Download,
  MoreHorizontal,
  Search,
  ShieldAlert,
  ShieldCheck,
  Table2,
} from "lucide-react";
import {
  EventsByTypeDonut,
  KpiSparkCard,
  WideAlertsAreaChart,
} from "@/components/AuditCharts";
import { AuditTable, type UnifiedAuditRow } from "@/components/AuditTable";
import { useLiveSync } from "@/components/RealtimeProvider";
import type {
  AuditDashboardTab,
  AuditSummaryRange,
  AuditSummaryResult,
} from "@/lib/audit/summary";

interface OwnedDocOption {
  id: string;
  title: string;
}

interface VerifyResult {
  ok: boolean;
  totalEntries: number;
  headHash: string | null;
  brokenSeq: number | null;
  reason: string | null;
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function AuditTrailView({
  isAdmin,
  currentUserEmail,
  ownedDocs,
  initialDocumentId,
  initialTab = "authorized",
  initialRange = "30d",
}: {
  isAdmin: boolean;
  currentUserEmail?: string;
  ownedDocs: OwnedDocOption[];
  initialDocumentId?: string;
  initialTab?: AuditDashboardTab;
  initialRange?: AuditSummaryRange;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [liveDocs, setLiveDocs] = useState<OwnedDocOption[] | null>(null);
  const docs = liveDocs ?? ownedDocs;
  const [selectedDocId, setSelectedDocId] = useState<string>(
    initialDocumentId || ""
  );
  const [activeTab, setActiveTab] = useState<AuditDashboardTab>(initialTab);
  const [range, setRange] = useState<AuditSummaryRange>(initialRange);

  const [summary, setSummary] = useState<AuditSummaryResult | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [showChartTable, setShowChartTable] = useState(false);
  const [visibleRows, setVisibleRows] = useState<UnifiedAuditRow[]>([]);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const syncUrlParams = useCallback(
    (nextTab: AuditDashboardTab, nextRange: AuditSummaryRange, nextDoc: string) => {
      const params = new URLSearchParams(searchParams?.toString() ?? "");
      params.set("tab", nextTab);
      params.set("range", nextRange);
      if (nextDoc) params.set("documentId", nextDoc);
      else params.delete("documentId");
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const fetchSummary = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ range, tab: activeTab });
      if (selectedDocId) qs.set("documentId", selectedDocId);
      const res = await fetch(`/api/audit/summary?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as AuditSummaryResult;
        setSummary(data);
      }
    } finally {
      setSummaryLoading(false);
    }
  }, [activeTab, range, selectedDocId]);

  useEffect(() => {
    setSummaryLoading(true);
    void fetchSummary();
  }, [fetchSummary]);

  const handleVerify = useCallback(async () => {
    if (!isAdmin) return;
    setVerifying(true);
    try {
      const res = await fetch("/api/audit/verify", { cache: "no-store" });
      if (res.ok || res.status === 409) {
        const data = (await res.json()) as VerifyResult;
        setVerifyResult(data);
      }
    } finally {
      setVerifying(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      void handleVerify();
    }
  }, [isAdmin, handleVerify]);

  const refreshDocOptions = useCallback(async () => {
    if (isAdmin) return;
    try {
      const res = await fetch("/api/documents?scope=owned", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setLiveDocs(
          (data.documents ?? []).map((d: { id: string; title: string }) => ({
            id: d.id,
            title: d.title,
          }))
        );
      }
    } catch {
      // Ignore transient errors
    }
  }, [isAdmin]);

  useLiveSync(
    () => {
      void fetchSummary();
      void refreshDocOptions();
    },
    {
      eventTypes: [
        "audit:created",
        "document:created",
        "document:deleted",
        "share:created",
        "share:updated",
        "share:revoked",
      ],
    }
  );

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [menuOpen]);

  function handleExportCsv() {
    const header = ["Status", "Item", "Action", "User", "Time", "Entry"];
    const lines = [header.map(escapeCsvCell).join(",")];
    for (const r of visibleRows) {
      const entry =
        r.seq !== null
          ? `#${r.seq}${r.entryHash ? ` (${r.entryHash.slice(0, 12)})` : ""}`
          : "";
      lines.push(
        [
          r.status,
          r.item,
          r.actionLabel,
          r.user,
          new Date(r.timestamp).toISOString(),
          entry,
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }

    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `trustvault-audit-${activeTab}-${range}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const endpoint = isAdmin
    ? selectedDocId
      ? `/api/audit?documentId=${encodeURIComponent(selectedDocId)}`
      : "/api/audit"
    : selectedDocId
      ? `/api/documents/${encodeURIComponent(selectedDocId)}/audit`
      : "/api/audit/mine";

  const tabs: Array<{ id: AuditDashboardTab; label: string }> = [
    { id: "authorized", label: "Authorized" },
    { id: "protected", label: "Protected" },
    { id: "alerts", label: "Alerts" },
  ];

  return (
    <div className="space-y-6">
      {/* Top Bar: centered tab switcher + right-aligned pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="hidden min-w-[140px] lg:block">
          {docs.length > 0 && (
            <select
              aria-label="Filter audit by document"
              value={selectedDocId}
              onChange={(e) => {
                const next = e.target.value;
                setSelectedDocId(next);
                syncUrlParams(activeTab, range, next);
              }}
              className="dash-input max-w-[200px] py-1.5 text-xs"
            >
              <option value="">
                {isAdmin ? "All documents" : "All my documents"}
              </option>
              {docs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
          )}
        </div>

        <nav
          aria-label="Audit views"
          className="flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-1"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setActiveTab(tab.id);
                  syncUrlParams(tab.id, range, selectedDocId);
                }}
                className={`relative whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[var(--accent-teal-dim)] text-[var(--accent-teal)] shadow-[0_0_14px_rgba(62,230,195,0.18)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => searchInputRef.current?.focus()}
            className="dash-pill text-xs"
          >
            <Search size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Search</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={visibleRows.length === 0}
            className="dash-pill text-xs"
          >
            <Download size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Export</span>
          </button>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-label="Audit options"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="dash-pill px-2.5"
            >
              <MoreHorizontal size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 z-40 mt-2 w-52 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel-elevated)] p-2 text-xs shadow-xl"
              >
                <div className="px-2 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                  Time range
                </div>
                {(["7d", "30d", "90d"] as AuditSummaryRange[]).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    role="menuitemradio"
                    aria-checked={range === opt}
                    onClick={() => {
                      setRange(opt);
                      syncUrlParams(activeTab, opt, selectedDocId);
                      setMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition ${
                      range === opt
                        ? "bg-[var(--accent-teal-dim)] text-[var(--accent-teal)]"
                        : "text-[var(--text-primary)] hover:bg-[var(--bg-panel)]"
                    }`}
                  >
                    <span>
                      {opt === "7d"
                        ? "Last 7 days"
                        : opt === "30d"
                          ? "Last 30 days"
                          : "Last 90 days"}
                    </span>
                    {range === opt && <span>Active</span>}
                  </button>
                ))}

                <div className="my-1.5 border-t border-[var(--border-subtle)]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowChartTable((prev) => !prev);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-panel)]"
                >
                  <Table2 size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {showChartTable ? "View as chart" : "View as table"}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Page Header + Integrity Seal */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-[var(--accent-teal)] sm:text-[32px]">
            Audit Log Overview
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Every action on your documents, recorded in a tamper-evident log.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && (
            <>
              {verifyResult && (
                <div
                  role={verifyResult.ok ? "status" : "alert"}
                  className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium ${
                    verifyResult.ok
                      ? "border-[var(--accent-teal)]/45 bg-[var(--accent-teal-dim)] text-[var(--accent-teal)]"
                      : "border-[var(--accent-red)]/50 bg-[var(--accent-red)]/15 text-[var(--accent-red)]"
                  }`}
                >
                  {verifyResult.ok ? (
                    <>
                      <ShieldCheck
                        size={15}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span className="tabular-nums">
                        Chain intact: {verifyResult.totalEntries} entries
                        checked
                      </span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert
                        size={15}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span className="tabular-nums">
                        Entry #{verifyResult.brokenSeq ?? 0} doesn&apos;t match
                        the rest of the log
                      </span>
                    </>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={handleVerify}
                disabled={verifying}
                className="dash-pill-teal text-xs"
              >
                <ShieldCheck size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>{verifying ? "Checking..." : "Verify chain"}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Stat Row */}
      <div className="grid gap-4 md:grid-cols-2">
        <KpiSparkCard
          label="Authorized"
          value={summary?.totals.allowed ?? 0}
          sublabel={`Allowed actions in last ${range}`}
          series={summary?.dailySeries ?? []}
          valueKey="allowed"
          calloutCaption="allowed"
          loading={summaryLoading}
        />

        <KpiSparkCard
          label="Protected"
          value={summary?.totals.protectedDocuments ?? 0}
          sublabel={`${summary?.totals.activeShares ?? 0} active shares enforced`}
          series={summary?.dailySeries ?? []}
          valueKey={activeTab === "alerts" ? "denied" : "allowed"}
          calloutCaption={activeTab === "alerts" ? "alerts" : "events"}
          loading={summaryLoading}
        />
      </div>

      {/* Wide Chart + Events by type Donut */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <WideAlertsAreaChart
            title="Alerts"
            series={summary?.dailySeries ?? []}
            valueKey="denied"
            loading={summaryLoading}
            showTable={showChartTable}
          />
        </div>
        <div>
          <EventsByTypeDonut
            byType={
              summary?.byType ?? {
                view: 0,
                download: 0,
                share: 0,
                revoke: 0,
                upload: 0,
                login: 0,
                denied: 0,
              }
            }
            loading={summaryLoading}
          />
        </div>
      </div>

      {/* Table Section */}
      <AuditTable
        endpoint={endpoint}
        documentId={selectedDocId || undefined}
        enableRealtime
        isAdmin={isAdmin}
        currentUserEmail={currentUserEmail}
        activeTab={activeTab}
        brokenSeq={
          verifyResult && !verifyResult.ok ? verifyResult.brokenSeq : null
        }
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchInputRef={searchInputRef}
        onFilteredRowsChange={setVisibleRows}
      />
    </div>
  );
}
