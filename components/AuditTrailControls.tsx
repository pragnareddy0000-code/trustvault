"use client";

import { useEffect } from "react";
import {
  Check,
  Download,
  MoreHorizontal,
  Search,
  ShieldAlert,
  ShieldCheck,
  Table2,
  Wrench,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PageHeader } from "@/components/ui/PageHeader";
import type { AuditDashboardTab, AuditSummaryRange } from "@/lib/audit/summary";
import type { OwnedDocOption, VerifyResult } from "./useAuditTrailData";

const AUDIT_TABS: Array<{ id: AuditDashboardTab; label: string }> = [
  { id: "authorized", label: "Authorized" },
  { id: "protected", label: "Protected" },
  { id: "alerts", label: "Alerts" },
];

const RANGE_OPTIONS: Array<{ value: AuditSummaryRange; label: string }> = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
];

export function AuditToolbar({
  isAdmin,
  docs,
  selectedDocId,
  activeTab,
  range,
  canExport,
  showCharts,
  showChartTable,
  onSelectDoc,
  onSelectTab,
  onSelectRange,
  onToggleCharts,
  onToggleChartTable,
  onFocusSearch,
  onExportCsv,
}: {
  isAdmin: boolean;
  docs: OwnedDocOption[];
  selectedDocId: string;
  activeTab: AuditDashboardTab;
  range: AuditSummaryRange;
  canExport: boolean;
  showCharts: boolean;
  showChartTable: boolean;
  onSelectDoc: (docId: string) => void;
  onSelectTab: (tab: AuditDashboardTab) => void;
  onSelectRange: (nextRange: AuditSummaryRange) => void;
  onToggleCharts: () => void;
  onToggleChartTable: () => void;
  onFocusSearch: () => void;
  onExportCsv: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-3.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <div
          role="group"
          aria-label="Audit log category"
          className="flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-1"
        >
          {AUDIT_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectTab(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition ${
                  active
                    ? "bg-[#ECEAF2] text-[#2B2644]"
                    : "text-[#667085] hover:text-[#111111]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {docs.length > 0 && (
          <select
            aria-label="Filter audit by document"
            value={selectedDocId}
            onChange={(e) => onSelectDoc(e.target.value)}
            className="tv-input w-auto max-w-[220px] min-h-[36px] py-1 text-[12px]"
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

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onFocusSearch}
          className="tv-btn-secondary min-h-[36px] px-3 py-1 text-[12px]"
        >
          <Search size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>Search</span>
        </button>

        <button
          type="button"
          onClick={onExportCsv}
          disabled={!canExport}
          className="tv-btn-secondary min-h-[36px] px-3 py-1 text-[12px]"
        >
          <Download size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>Export CSV</span>
        </button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Audit options"
              className="tv-btn-secondary min-h-[36px] px-2.5 py-1"
            >
              <MoreHorizontal size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="text-[11px] font-semibold text-[#98A2B3] uppercase">
              Date Range
            </DropdownMenuLabel>
            {RANGE_OPTIONS.map((opt) => (
              <DropdownMenuItem
                key={opt.value}
                onClick={() => onSelectRange(opt.value)}
                className="justify-between"
              >
                <span>{opt.label}</span>
                {range === opt.value && (
                  <Check size={14} className="text-[#2B2644]" />
                )}
              </DropdownMenuItem>
            ))}

            <DropdownMenuSeparator />

            <DropdownMenuItem onClick={onToggleCharts}>
              <Table2 size={14} strokeWidth={1.75} />
              <span>{showCharts ? "Hide analytics charts" : "Show analytics charts"}</span>
            </DropdownMenuItem>

            {showCharts && (
              <DropdownMenuItem onClick={onToggleChartTable}>
                <Table2 size={14} strokeWidth={1.75} />
                <span>{showChartTable ? "View chart as graph" : "View chart as table"}</span>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

export function AuditIntegrityHeader({
  isAdmin,
  verifyResult,
  verifying,
  repairing,
  onVerify,
  onOpenRepair,
}: {
  isAdmin: boolean;
  verifyResult: VerifyResult | null;
  verifying: boolean;
  repairing: boolean;
  onVerify: () => void;
  onOpenRepair: () => void;
}) {
  return (
    <PageHeader
      title="Audit Logs"
      subtitle="Monitor document access, account events and activity across your vault."
      action={
        isAdmin ? (
          <div className="flex flex-wrap items-center gap-2.5">
            {verifyResult && (
              <div
                role={verifyResult.ok ? "status" : "alert"}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12px] font-medium ${
                  verifyResult.ok
                    ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                    : "border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]"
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
                      {verifyResult.checkpointSeq
                        ? ` (checkpoint #${verifyResult.checkpointSeq})`
                        : ""}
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
                      Entry #{verifyResult.brokenSeq ?? 0} mismatch detected
                    </span>
                  </>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onVerify}
              disabled={verifying || repairing}
              className="tv-btn-primary"
            >
              <ShieldCheck size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>{verifying ? "Checking..." : "Verify chain"}</span>
            </button>

            {verifyResult && !verifyResult.ok && (
              <button
                type="button"
                onClick={onOpenRepair}
                disabled={repairing}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3.5 text-[13px] font-semibold text-[#B45309] transition hover:bg-[#FEF3C7]"
              >
                <Wrench size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>Clear &amp; repair chain</span>
              </button>
            )}
          </div>
        ) : undefined
      }
    />
  );
}

export function RepairChainDialog({
  verifyResult,
  repairing,
  repairError,
  onCancel,
  onConfirm,
}: {
  verifyResult: VerifyResult;
  repairing: boolean;
  repairError: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !repairing) onCancel();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onCancel, repairing]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !repairing) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="repair-chain-dialog-title"
        className="w-full max-w-md space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xl"
      >
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#FDE68A] bg-[#FFFBEB] text-[#D97706]">
            <ShieldAlert size={20} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div>
            <h2
              id="repair-chain-dialog-title"
              className="text-[16px] font-semibold text-[#111111]"
            >
              Clear &amp; repair audit chain
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-[#667085]">
              A hash break was detected at entry{" "}
              <span className="font-mono font-semibold text-[#111111]">
                #{verifyResult.brokenSeq ?? 0}
              </span>
              {verifyResult.reason ? ` (${verifyResult.reason})` : ""}.
            </p>
            <p className="mt-2 text-[13px] leading-relaxed text-[#667085]">
              Repairing appends a permanent{" "}
              <span className="font-mono font-semibold text-[#111111]">
                audit_repaired
              </span>{" "}
              checkpoint record, clears the current break markers, and resumes
              SHA-256 verification from the new checkpoint without deleting or
              altering historical rows.
            </p>
          </div>
        </div>

        {repairError && (
          <p
            role="alert"
            className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]"
          >
            {repairError}
          </p>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={repairing}
            onClick={onCancel}
            className="tv-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={repairing}
            onClick={onConfirm}
            className="tv-btn-primary"
          >
            {repairing ? "Repairing..." : "Confirm repair"}
          </button>
        </div>
      </div>
    </div>
  );
}
