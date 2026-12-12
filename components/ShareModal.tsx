"use client";

import { X } from "lucide-react";
import { NativeDialog } from "@/components/ui/NativeDialog";
import { SharePanel, type ShareItem } from "@/components/SharePanel";

interface ShareModalProps {
  open: boolean;
  documentId: string | null;
  documentTitle?: string;
  initialShares?: ShareItem[];
  onClose: () => void;
  onChanged?: () => void;
}

export function ShareModal({
  open,
  documentId,
  documentTitle,
  initialShares,
  onClose,
  onChanged,
}: ShareModalProps) {
  if (!open || !documentId) return null;

  return (
    <NativeDialog
      open={open}
      ariaLabelledBy="tv-share-modal-title"
      className="max-w-[920px]"
      onClose={onClose}
    >
      <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="tv-share-modal-title"
                className="text-[16px] font-semibold text-[#111111]"
              >
                Access &amp; Sharing
              </h2>
              {documentTitle && (
                <span className="max-w-xs truncate rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[11px] font-medium text-[#667085]">
                  {documentTitle}
                </span>
              )}
            </div>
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

        <div className="mt-1">
          <SharePanel
            documentId={documentId}
            initialShares={initialShares ?? []}
            fetchOnMount={initialShares === undefined}
            embedded
            onChanged={onChanged}
          />
        </div>
    </NativeDialog>
  );
}
