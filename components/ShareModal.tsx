"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { SharePanel } from "@/components/SharePanel";

interface ShareModalProps {
  open: boolean;
  documentId: string | null;
  documentTitle?: string;
  onClose: () => void;
  onChanged?: () => void;
}

export function ShareModal({
  open,
  documentId,
  documentTitle,
  onClose,
  onChanged,
}: ShareModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !documentId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tv-share-modal-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E7EB] pb-4">
          <div className="min-w-0">
            <h2
              id="tv-share-modal-title"
              className="text-[18px] font-semibold text-[#111111]"
            >
              Share document
            </h2>
            {documentTitle && (
              <p className="mt-1 truncate text-[13px] text-[#667085]">
                {documentTitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#667085] transition hover:bg-[#F5F5F5] hover:text-[#111111]"
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4">
          <SharePanel
            documentId={documentId}
            initialShares={[]}
            fetchOnMount
            embedded
            onChanged={onChanged}
          />
        </div>
      </div>
    </div>
  );
}
