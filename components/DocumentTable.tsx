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
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
        {mode === "owned"
          ? "You have not uploaded any documents yet."
          : "No documents are currently shared with you."}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
          <tr>
            <th className="px-4 py-3">Title</th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3">Size</th>
            {mode === "shared" && <th className="px-4 py-3">Owner</th>}
            {mode === "shared" && <th className="px-4 py-3">Access</th>}
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800">
          {documents.map((doc) => (
            <tr key={doc.id} className="hover:bg-slate-800/30">
              <td className="px-4 py-3">
                <Link
                  href={`/dashboard/documents/${doc.id}`}
                  className="font-medium text-sky-300 hover:underline"
                >
                  {doc.title}
                </Link>
                <div className="text-xs text-slate-500">
                  {doc.originalFilename}
                </div>
              </td>
              <td className="px-4 py-3 text-xs text-slate-300">
                {formatFileTypeLabel(doc.mimeType, doc.originalFilename)}
              </td>
              <td className="px-4 py-3 text-xs text-slate-300">
                {formatBytes(doc.sizeBytes)}
              </td>
              {mode === "shared" && (
                <td className="px-4 py-3 text-xs text-slate-300">
                  {doc.ownerEmail || "—"}
                </td>
              )}
              {mode === "shared" && (
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        doc.permission === "download"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : doc.permission === "view_once"
                            ? "bg-purple-500/15 text-purple-300"
                            : "bg-amber-500/15 text-amber-300"
                      }`}
                    >
                      {doc.permission === "view_once"
                        ? "view once"
                        : doc.permission}
                    </span>
                    {doc.expiresAt && (
                      <span className="text-xs text-slate-400">
                        Expires on {new Date(doc.expiresAt).toLocaleString()}
                      </span>
                    )}
                  </div>
                </td>
              )}
              <td className="px-4 py-3 text-right">
                <Link
                  href={`/dashboard/documents/${doc.id}`}
                  className="rounded-md border border-slate-700 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  Open
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

