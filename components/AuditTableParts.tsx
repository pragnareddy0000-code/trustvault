"use client";

import { AlertCircle, Info, Search, X } from "lucide-react";
import { NativeDialog } from "@/components/ui/NativeDialog";
import { SelectDropdown } from "@/components/ui/SelectDropdown";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDateTime } from "@/lib/utils/format";
import type { UnifiedAuditRow } from "./AuditTable";

const AUDIT_EVENT_OPTIONS = [
  { value: "all", label: "All events" },
  { value: "upload", label: "Document Upload" },
  { value: "download", label: "Document Download" },
  { value: "view", label: "Document Preview" },
  { value: "share", label: "Document Share" },
  { value: "revoke", label: "Access Revoked" },
  { value: "delete", label: "Document Deletion" },
  { value: "login", label: "Login" },
  { value: "logout", label: "Logout" },
  { value: "password_changed", label: "Password Change" },
  { value: "access_denied", label: "Access Denied" },
];

const AUDIT_STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "Allowed", label: "Allowed" },
  { value: "Denied", label: "Denied" },
  { value: "Expired", label: "Expired" },
];

export function AuditTableHeader({
  count,
  query,
  onQueryChange,
  eventFilter,
  onEventFilterChange,
  statusFilter,
  onStatusFilterChange,
  searchInputRef,
}: {
  count: number;
  query: string;
  onQueryChange: (next: string) => void;
  eventFilter: string;
  onEventFilterChange: (next: string) => void;
  statusFilter: string;
  onStatusFilterChange: (next: string) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-[#E5E7EB] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-center gap-2.5">
        <h2 className="text-[16px] font-semibold text-[#111111]">
          Recent Logs
        </h2>
        <span className="tabular-nums rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-0.5 text-[12px] font-medium text-[#667085]">
          {count}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[200px] flex-1 sm:w-64 sm:flex-initial">
          <Search
            size={15}
            strokeWidth={1.75}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#98A2B3]"
          />
          <label htmlFor="audit-table-search" className="sr-only">
            Search logs by document, user, or action
          </label>
          <input
            ref={searchInputRef}
            id="audit-table-search"
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search logs..."
            className="tv-input pl-9"
          />
        </div>

        <SelectDropdown
          id="audit-event-filter"
          ariaLabel="Filter by event type"
          value={eventFilter}
          options={AUDIT_EVENT_OPTIONS}
          onChange={onEventFilterChange}
          className="min-h-[40px] min-w-[155px]"
        />

        <SelectDropdown
          id="audit-status-filter"
          ariaLabel="Filter by status"
          value={statusFilter}
          options={AUDIT_STATUS_OPTIONS}
          onChange={onStatusFilterChange}
          align="end"
          className="min-h-[40px] min-w-[130px]"
        />
      </div>
    </div>
  );
}

export function AuditTableErrorBanner({
  error,
  onRetry,
}: {
  error: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 border-b border-[#FECACA] bg-[#FEF2F2] px-5 py-3 text-[12px] text-[#DC2626]"
    >
      <span className="flex items-center gap-2">
        <AlertCircle size={15} strokeWidth={1.75} aria-hidden="true" />
        <span>{error}</span>
      </span>
      <button
        type="button"
        onClick={onRetry}
        className="tv-btn-secondary min-h-[30px] px-3 py-1 text-[12px]"
      >
        Try again
      </button>
    </div>
  );
}

export function AuditRowsTable({
  rows,
  brokenSeq,
  onSelectRow,
}: {
  rows: UnifiedAuditRow[];
  brokenSeq: number | null;
  onSelectRow: (row: UnifiedAuditRow) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[800px] text-left text-[13px]">
        <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[12px] font-medium text-[#667085]">
          <tr>
            <th scope="col" className="px-5 py-3">
              Timestamp
            </th>
            <th scope="col" className="px-4 py-3">
              Event
            </th>
            <th scope="col" className="px-4 py-3">
              User
            </th>
            <th scope="col" className="px-4 py-3">
              Resource
            </th>
            <th scope="col" className="px-4 py-3">
              Status
            </th>
            <th scope="col" className="px-5 py-3 text-right">
              Details
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#F3F4F6]">
          {rows.map((row) => {
            const isAfterBreak =
              typeof brokenSeq === "number" &&
              row.seq !== null &&
              row.seq >= brokenSeq;

            const statusTone =
              row.status === "Allowed"
                ? "success"
                : row.status === "Denied"
                  ? "error"
                  : "warning";

            return (
              <tr
                key={row.key}
                className={
                  isAfterBreak
                    ? "border-l-2 border-[#DC2626] bg-[#FEF2F2]"
                    : "transition-colors hover:bg-[#F9FAFB]"
                }
              >
                <td className="tabular-nums whitespace-nowrap px-5 py-3 text-[12px] text-[#667085]">
                  {formatDateTime(row.timestamp)}
                </td>

                <td className="whitespace-nowrap px-4 py-3 font-medium text-[#111111]">
                  {row.actionLabel}
                </td>

                <td
                  className="max-w-[190px] truncate px-4 py-3 text-[#667085]"
                  title={row.user}
                >
                  {row.user}
                </td>

                <td
                  className="max-w-[200px] truncate px-4 py-3 font-medium text-[#111111]"
                  title={row.item}
                >
                  {row.item}
                </td>

                <td className="whitespace-nowrap px-4 py-3">
                  <StatusBadge
                    label={row.status === "Allowed" ? "Success" : row.status}
                    tone={statusTone}
                  />
                </td>

                <td className="whitespace-nowrap px-5 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => onSelectRow(row)}
                    aria-label={`Inspect details for ${row.actionLabel}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[12px] font-medium text-[#111111] transition hover:bg-[#F9FAFB]"
                  >
                    <Info size={13} strokeWidth={1.75} aria-hidden="true" />
                    <span>Details</span>
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function AuditEventDrawer({
  row,
  onClose,
}: {
  row: UnifiedAuditRow | null;
  onClose: () => void;
}) {
  if (!row) return null;

  const statusTone =
    row.status === "Allowed"
      ? "success"
      : row.status === "Denied"
        ? "error"
        : "warning";

  return (
    <NativeDialog
      open={Boolean(row)}
      variant="drawer"
      ariaLabelledBy="audit-drawer-title"
      onClose={onClose}
    >
      <div className="space-y-6 overflow-y-auto">
          <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-wide text-[#2B2644] uppercase">
                Audit Event Details
              </p>
              <h2
                id="audit-drawer-title"
                className="mt-1 text-[18px] font-semibold text-[#111111]"
              >
                {row.actionLabel}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close audit event details"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F5F5] hover:text-[#111111]"
            >
              <X size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <dl className="space-y-4 text-[13px]">
            <div>
              <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                Status
              </dt>
              <dd className="mt-1">
                <StatusBadge
                  label={row.status === "Allowed" ? "Success" : row.status}
                  tone={statusTone}
                />
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                Timestamp
              </dt>
              <dd className="tabular-nums mt-0.5 text-[#111111]">
                {formatDateTime(row.timestamp)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                User
              </dt>
              <dd className="mt-0.5 break-all text-[#111111]">{row.user}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                Resource
              </dt>
              <dd className="mt-0.5 break-words font-medium text-[#111111]">
                {row.item}
              </dd>
            </div>
          </dl>
        </div>

        <div className="border-t border-[#E5E7EB] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="tv-btn-secondary w-full"
          >
            Close
          </button>
        </div>
    </NativeDialog>
  );
}
