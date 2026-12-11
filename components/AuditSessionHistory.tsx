"use client";

import { Clock, LogIn, LogOut } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { SessionAuditItem } from "./AuditTable";
import {
  formatLocalTimestamp,
  formatSessionSource,
  type UserSessionHistory,
} from "./auditTableUtils";

function SessionSlotCard({
  label,
  event,
  emptyText,
  kind,
}: {
  label: string;
  event: SessionAuditItem | null;
  emptyText: string;
  kind: "login" | "logout";
}) {
  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-[#667085]">{label}</span>
        {kind === "login" ? (
          <LogIn
            size={14}
            strokeWidth={1.75}
            aria-hidden="true"
            className="text-[#15803D]"
          />
        ) : (
          <LogOut
            size={14}
            strokeWidth={1.75}
            aria-hidden="true"
            className="text-[#2B2644]"
          />
        )}
      </div>
      {event ? (
        <>
          <p className="tabular-nums mt-2 text-[13px] font-semibold text-[#111111]">
            {formatLocalTimestamp(event.createdAt)}
          </p>
          <p className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#98A2B3]">
            <span className="truncate">
              {formatSessionSource(event.metadata ?? {}, event.action)}
            </span>
            <span className="tabular-nums shrink-0 font-mono">
              #{event.seq}
            </span>
          </p>
        </>
      ) : (
        <p className="mt-2 text-[12px] text-[#98A2B3]">{emptyText}</p>
      )}
    </div>
  );
}

export function SessionHistoryPanel({
  loading,
  isAdmin,
  activeSessionEmail,
  sessionUserEmails,
  userSessionHistory,
  onSelectSessionEmail,
}: {
  loading: boolean;
  isAdmin: boolean;
  activeSessionEmail: string;
  sessionUserEmails: string[];
  userSessionHistory: UserSessionHistory;
  onSelectSessionEmail: (email: string) => void;
}) {
  const slots = [
    {
      label: "Latest login",
      event: userSessionHistory.latestLogin,
      emptyText: "No login recorded yet",
      kind: "login" as const,
    },
    {
      label: "Previous login",
      event: userSessionHistory.previousLogin,
      emptyText: "No previous login recorded",
      kind: "login" as const,
    },
    {
      label: "Latest logout",
      event: userSessionHistory.latestLogout,
      emptyText: "No logout recorded yet",
      kind: "logout" as const,
    },
    {
      label: "Previous logout",
      event: userSessionHistory.previousLogout,
      emptyText: "No previous logout recorded",
      kind: "logout" as const,
    },
  ];

  return (
    <section
      aria-label="User login and logout history"
      className="tv-card overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Clock
              size={15}
              strokeWidth={1.75}
              aria-hidden="true"
              className="text-[#2B2644]"
            />
            <h2 className="text-[15px] font-semibold text-[#111111]">
              Session Sign-In &amp; Sign-Out History
            </h2>
          </div>
          <p className="mt-0.5 truncate text-[12px] text-[#667085]">
            {activeSessionEmail
              ? `Session records for ${activeSessionEmail}`
              : "Current and previous sign-in and sign-out timestamps"}
          </p>
        </div>

        {isAdmin && sessionUserEmails.length > 1 && (
          <div>
            <label htmlFor="audit-session-user" className="sr-only">
              Select user session history
            </label>
            <select
              id="audit-session-user"
              value={activeSessionEmail}
              onChange={(e) => onSelectSessionEmail(e.target.value)}
              className="tv-input max-w-[240px] py-1.5 text-[12px]"
            >
              {sessionUserEmails.map((email) => (
                <option key={email} value={email}>
                  {email}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {loading ? (
        <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-20 animate-pulse rounded-xl bg-[#F3F4F6]"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {slots.map((slot) => (
              <SessionSlotCard
                key={slot.label}
                label={slot.label}
                event={slot.event}
                emptyText={slot.emptyText}
                kind={slot.kind}
              />
            ))}
          </div>

          {userSessionHistory.scoped.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
              <table className="w-full min-w-[540px] text-left text-[12px]">
                <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[#667085]">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      Event
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      Details
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      Time
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-2.5 text-right font-medium"
                    >
                      Entry
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {userSessionHistory.scoped.slice(0, 8).map((ev) => {
                    const isLogin = ev.action === "login";
                    return (
                      <tr
                        key={`session-${ev.seq}`}
                        className="hover:bg-[#F9FAFB]"
                      >
                        <td className="whitespace-nowrap px-4 py-2.5">
                          <StatusBadge
                            label={isLogin ? "Signed in" : "Signed out"}
                            tone={isLogin ? "success" : "accent"}
                          />
                        </td>
                        <td className="px-4 py-2.5 text-[#667085]">
                          {formatSessionSource(ev.metadata ?? {}, ev.action)}
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-4 py-2.5 text-[#111111]">
                          {formatLocalTimestamp(ev.createdAt)}
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-4 py-2.5 text-right font-mono">
                          <span className="text-[#111111]">#{ev.seq}</span>
                          <span className="ml-2 text-[#98A2B3]">
                            {ev.entryHash.slice(0, 8)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
