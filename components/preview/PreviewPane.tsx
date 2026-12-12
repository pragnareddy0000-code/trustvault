"use client";

import {
  MissingObjectNotice,
  NativeInlinePreview,
  OfficePreviewToolbar,
  OfficePreviewViewport,
  PreviewUnavailableNotice,
} from "./PreviewViews";
import { useOfficePreview } from "./useOfficePreview";

const PPTX_MIME =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const NATIVE_INLINE_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/json",
  "video/mp4",
]);

export interface PreviewPaneProps {
  documentId: string;
  mimeType: string;
  title: string;
  canDownload: boolean;
  hasStoredObject?: boolean;
  isViewOnce?: boolean;
  onViewExpired?: () => void;
}

export default function PreviewPane({
  documentId,
  mimeType,
  title,
  canDownload,
  hasStoredObject = true,
  isViewOnce = false,
  onViewExpired,
}: PreviewPaneProps) {
  const isPptx = mimeType === PPTX_MIME;
  const isXlsx = mimeType === XLSX_MIME;
  const isOfficeClient = isPptx || isXlsx;
  const isNativeInline = NATIVE_INLINE_MIMES.has(mimeType);

  const office = useOfficePreview({
    documentId,
    mimeType,
    isPptx,
    isXlsx,
    isOfficeClient,
    hasStoredObject,
    isViewOnce,
    onViewExpired,
  });

  if (!hasStoredObject) {
    return <MissingObjectNotice />;
  }

  if (isNativeInline) {
    return (
      <NativeInlinePreview
        documentId={documentId}
        mimeType={mimeType}
        title={title}
        isViewOnce={isViewOnce}
        onExpired={onViewExpired}
      />
    );
  }

  if (!isOfficeClient) {
    return (
      <PreviewUnavailableNotice mimeType={mimeType} canDownload={canDownload} />
    );
  }

  return (
    <div className="dash-panel overflow-hidden">
      <OfficePreviewToolbar
        isPptx={isPptx}
        slideDims={office.slideDims}
        loading={office.loading}
        renderError={office.renderError}
        fitWidth={office.fitWidth}
        currentSlide={office.currentSlide}
        totalSlides={office.totalSlides}
        onToggleFitWidth={() => office.setFitWidth((prev) => !prev)}
        onPrevSlide={office.handlePrevSlide}
        onNextSlide={office.handleNextSlide}
      />

      <OfficePreviewViewport
        isPptx={isPptx}
        isXlsx={isXlsx}
        fitWidth={office.fitWidth}
        containerWidth={office.containerWidth}
        slideDims={office.slideDims}
        loading={office.loading}
        renderError={office.renderError}
        outerViewportRef={office.outerViewportRef}
        shadowHostRef={office.shadowHostRef}
      />
    </div>
  );
}
