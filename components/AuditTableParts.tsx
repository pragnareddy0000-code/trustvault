"use client";

import { useEffect } from "react";
import { AlertCircle, Info, Search, ShieldAlert, X } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDateTime } from "@/lib/utils/format";
import type { UnifiedAuditRow } from "./AuditTable";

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

        <label htmlFor="audit-event-filter" className="sr-only">
          Filter by event type
        </label>
        <select
          id="audit-event-filter"
          value={eventFilter}
          onChange={(e) => onEventFilterChange(e.target.value)}
          className="tv-input w-auto min-w-[150px]"
        >
          <option value="all">All events</option>
          <option value="upload">Document Upload</option>
          <option value="download">Document Download</option>
          <option value="view">Document Preview</option>
          <option value="share">Document Share</option>
          <option value="revoke">Access Revoked</option>
          <option value="delete">Document Deletion</option>
          <option value="login">Login</option>
          <option value="logout">Logout</option>
          <option value="password_changed">Password Change</option>
          <option value="access_denied">Access Denied</option>
        </select>

        <label htmlFor="audit-status-filter" className="sr-only">
          Filter by status
        </label>
        <select
          id="audit-status-filter"
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
          className="tv-input w-auto min-w-[130px]"
        >
          <option value="all">All statuses</option>
          <option value="Allowed">Allowed</option>
          <option value="Denied">Denied</option>
          <option value="Expired">Expired</option>
        </select>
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
              User / Actor
            </th>
            <th scope="col" className="px-4 py-3">
              Resource
            </th>
            <th scope="col" className="px-4 py-3">
              Status
            </th>
            <th scope="col" className="px-4 py-3">
              Entry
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

                <td className="tabular-nums whitespace-nowrap px-4 py-3 font-mono text-[12px]">
                  {row.seq !== null ? (
                    <span className="inline-flex items-center gap-2">
                      {isAfterBreak && (
                        <span
                          title="Entry at or after integrity break"
                          className="inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-[#DC2626]"
                        >
                          <ShieldAlert
                            size={13}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>
                            {row.seq === brokenSeq ? "Break" : "Unverified"}
                          </span>
                        </span>
                      )}
                      <span className="text-[#111111]">#{row.seq}</span>
                      <span className="text-[#98A2B3]">
                        {row.entryHash ? row.entryHash.slice(0, 8) : ""}
                      </span>
                    </span>
                  ) : (
                    <span className="text-[#98A2B3]">—</span>
                  )}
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
  useEffect(() => {
    if (!row) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [row, onClose]);

  if (!row) return null;

  const metaEntries = Object.entries(row.metadata ?? {});
  const statusTone =
    row.status === "Allowed"
      ? "success"
      : row.status === "Denied"
        ? "error"
        : "warning";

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
        aria-labelledby="audit-drawer-title"
        className="flex h-full w-full max-w-md flex-col justify-between border-l border-[#E5E7EB] bg-white p-6 shadow-2xl"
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
                Actor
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
            {row.seq !== null && (
              <div>
                <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                  Ledger Entry
                </dt>
                <dd className="mt-0.5 font-mono text-[12px] text-[#111111]">
                  #{row.seq}
                </dd>
              </div>
            )}
            {row.entryHash && (
              <div>
                <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                  Entry SHA-256 Hash
                </dt>
                <dd className="mt-0.5 break-all rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-2 font-mono text-[11px] text-[#667085]">
                  {row.entryHash}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-[11px] font-medium text-[#98A2B3] uppercase">
                Safe Event Metadata
              </dt>
              <dd className="mt-1.5">
                {metaEntries.length === 0 ? (
                  <p className="text-[12px] text-[#98A2B3]">
                    No additional metadata recorded for this event.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-[#F9FAFB]">
                    {metaEntries.map(([k, v]) => (
                      <div
                        key={k}
                        className="flex items-start justify-between gap-3 px-3 py-2 text-[12px]"
                      >
                        <span className="font-mono text-[#667085]">{k}</span>
                        <span className="break-all text-right font-medium text-[#111111]">
                          {typeof v === "object"
                            ? JSON.stringify(v)
                            : String(v)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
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
      </aside>
    </div>
  );
}
