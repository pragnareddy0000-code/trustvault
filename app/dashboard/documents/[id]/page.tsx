"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ShareModal } from "@/components/ShareModal";
import {
  DocumentHeaderCard,
  DocumentStatusView,
  ViewOnceBanner,
} from "./DocumentStatusViews";
import { useDocumentDetail } from "./useDocumentDetail";

const PreviewPane = dynamic(
  () => import("@/components/preview/PreviewPane"),
  {
    ssr: false,
    loading: () => (
      <div className="tv-card space-y-3 p-6">
        <div className="h-6 w-1/3 animate-pulse rounded bg-[#F3F4F6]" />
        <div className="h-[480px] w-full animate-pulse rounded-lg bg-[#F3F4F6]" />
      </div>
    ),
  }
);

const NATIVE_VIEW_LINK_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/json",
  "video/mp4",
]);

export default function DocumentDetailPage() {
  const params = useParams<{ id: string }>();
  const detail = useDocumentDetail(params.id);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  if (detail.loading || detail.error || !detail.doc) {
    return (
      <DocumentStatusView
        loading={detail.loading}
        errorCode={detail.errorCode}
        error={detail.error}
      />
    );
  }

  const { doc, permission, hasStoredObject } = detail;
  const isOwnerOrAdmin = permission === "owner" || permission === "admin";
  const canDownload = permission === "download" || isOwnerOrAdmin;
  const isViewOnce = permission === "view_once";
  const showOpenTabLink =
    hasStoredObject && !isViewOnce && NATIVE_VIEW_LINK_MIMES.has(doc.mimeType);

  return (
    <div className="space-y-6">
      {isViewOnce && <ViewOnceBanner onClose={detail.closeViewOnce} />}

      <DocumentHeaderCard
        doc={doc}
        permission={permission}
        shareExpiresAt={detail.shareExpiresAt}
        showOpenTabLink={showOpenTabLink}
        showDownloadLink={hasStoredObject && canDownload}
        isOwnerOrAdmin={isOwnerOrAdmin}
        deleting={detail.deleting}
        onOpenShare={() => setShareModalOpen(true)}
        onRequestDelete={() => {
          detail.setDeleteError(null);
          detail.setDeleteDialogOpen(true);
        }}
      />

      <PreviewPane
        documentId={doc.id}
        mimeType={doc.mimeType}
        title={doc.title}
        canDownload={canDownload}
        hasStoredObject={hasStoredObject}
        isViewOnce={isViewOnce}
        onViewExpired={() => {
          if (isViewOnce) detail.closeViewOnce();
          void detail.loadDocument();
        }}
      />

      {isOwnerOrAdmin && (
        <ShareModal
          open={shareModalOpen}
          documentId={doc.id}
          documentTitle={doc.title}
          initialShares={detail.shares}
          onClose={() => setShareModalOpen(false)}
          onChanged={detail.loadDocument}
        />
      )}

      <ConfirmDialog
        open={detail.deleteDialogOpen}
        title="Delete this document?"
        itemName={doc.title}
        description="This action will remove the selected document from your vault and immediately revoke all active shares."
        confirmLabel="Delete document"
        destructive
        loading={detail.deleting}
        error={detail.deleteError}
        onConfirm={detail.handleDelete}
        onCancel={() => {
          if (!detail.deleting) {
            detail.setDeleteError(null);
            detail.setDeleteDialogOpen(false);
          }
        }}
      />
    </div>
  );
}
