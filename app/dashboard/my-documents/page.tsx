"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DocumentTable,
  type DocumentListItem,
} from "@/components/DocumentTable";
import { LiveBadge } from "@/components/LiveBadge";
import { useLiveSync } from "@/components/RealtimeProvider";
import { UploadForm } from "@/components/UploadForm";

export default function MyDocumentsPage() {
  const [docs, setDocs] = useState<DocumentListItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDocs = useCallback(async () => {
    try {
      const res = await fetch("/api/documents?scope=owned", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setDocs(data.documents ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  useLiveSync(loadDocs, {
    eventTypes: [
      "document:created",
      "document:deleted",
      "share:created",
      "share:updated",
      "share:revoked",
    ],
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-[var(--accent-teal)]">
            My Documents
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Private by default. Only you can access uploaded files until you
            explicitly share them.
          </p>
        </div>
        <LiveBadge />
      </div>

      <UploadForm onUploaded={loadDocs} />

      {loading ? (
        <div className="dash-panel p-6 text-sm text-[var(--text-secondary)]">
          Loading documents...
        </div>
      ) : (
        <DocumentTable documents={docs} mode="owned" />
      )}
    </div>
  );
}
