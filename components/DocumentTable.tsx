"use client";

import Link from "next/link";
import { formatFileTypeLabel } from "@/lib/upload/file-type-label";

export interface DocumentListItem {
  id: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  permission?: string;
  expiresAt?: string | null;
  ownerEmail?: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentTable({
  documents,
  mode,
}: {
  documents: DocumentListItem[];
  mode: "owned" | "shared";
}) {
  if (documents.length === 0) {
    return (
      <div className="dash-panel p-8 text-center text-sm text-[var(--text-secondary)]">
        {mode === "owned"
          ? "You have not uploaded any documents yet."
          : "No documents are currently shared with you."}
      </div>
    );
  }

  return (
    <div className="dash-panel overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-panel-elevated)]/60 text-[var(--text-secondary)]">
            <tr>
              <th scope="col" className="px-5 py-3 font-medium">
                Title
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Type
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Size
              </th>
              {mode === "shared" && (
                <th scope="col" className="px-4 py-3 font-medium">
                  Owner
                </th>
              )}
              {mode === "shared" && (
                <th scope="col" className="px-4 py-3 font-medium">
                  Access
                </th>
              )}
              <th scope="col" className="px-5 py-3 text-right font-medium">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {documents.map((doc) => (
              <tr
                key={doc.id}
                className="transition-colors hover:bg-[var(--bg-panel-elevated)]/40"
              >
                <td className="max-w-[260px] px-5 py-3">
                  <Link
                    href={`/dashboard/documents/${doc.id}`}
                    className="block truncate font-medium text-[var(--accent-teal)] hover:underline"
                    title={doc.title}
                  >
                    {doc.title}
                  </Link>
                  <div
                    className="truncate text-[11px] text-[var(--text-muted)]"
                    title={doc.originalFilename}
                  >
                    {doc.originalFilename}
                  </div>
                </td>
                <td className="px-4 py-3 text-[var(--text-secondary)]">
                  {formatFileTypeLabel(doc.mimeType, doc.originalFilename)}
                </td>
                <td className="tabular-nums whitespace-nowrap px-4 py-3 text-[var(--text-primary)]">
                  {formatBytes(doc.sizeBytes)}
                </td>
                {mode === "shared" && (
                  <td
                    className="max-w-[180px] truncate px-4 py-3 text-[var(--text-secondary)]"
                    title={doc.ownerEmail || "—"}
                  >
                    {doc.ownerEmail || "—"}
                  </td>
                )}
                {mode === "shared" && (
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          doc.permission === "download"
                            ? "bg-[var(--accent-teal-dim)] text-[var(--accent-teal)]"
                            : doc.permission === "view_once"
                              ? "bg-[var(--accent-purple)]/20 text-[#C4B5FD]"
                              : "bg-[var(--accent-amber)]/15 text-[var(--accent-amber)]"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${
                            doc.permission === "download"
                              ? "bg-[var(--accent-teal)]"
                              : doc.permission === "view_once"
                                ? "bg-[var(--accent-purple)]"
                                : "bg-[var(--accent-amber)]"
                          }`}
                        />
                        <span>
                          {doc.permission === "view_once"
                            ? "view once"
                            : doc.permission}
                        </span>
                      </span>
                      {doc.expiresAt && (
                        <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                          Expires {new Date(doc.expiresAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </td>
                )}
                <td className="whitespace-nowrap px-5 py-3 text-right">
                  <Link
                    href={`/dashboard/documents/${doc.id}`}
                    className="dash-pill text-xs"
                  >
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
