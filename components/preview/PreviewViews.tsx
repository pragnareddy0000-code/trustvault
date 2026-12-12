"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { computeFitScale, type SlideDimensions } from "./pptxLayout";

export function MissingObjectNotice() {
  return (
    <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-5 text-[13px] text-[#B45309]">
      This record was migrated from an earlier database table and does not have
      a file stored in Neon Object Storage. Upload a new copy under{" "}
      <strong>My Documents</strong> to preview or download it.
    </div>
  );
}

export function PreviewUnavailableNotice({
  mimeType,
  canDownload,
}: {
  mimeType: string;
  canDownload: boolean;
}) {
  return (
    <div className="tv-card p-6 text-[13px] text-[#667085]">
      <div className="font-semibold text-[#111111]">
        Preview not available
      </div>
      <p className="mt-1 text-[12px] text-[#667085]">
        Inline preview is not supported for <code>{mimeType}</code>.{" "}
        {canDownload
          ? "Use the Download button above to open this file locally."
          : "You have view-only access; download permission is required for this file type."}
      </p>
    </div>
  );
}

export function NativeInlinePreview({
  documentId,
  mimeType,
  title,
  isViewOnce,
  onExpired,
}: {
  documentId: string;
  mimeType: string;
  title: string;
  isViewOnce: boolean;
  onExpired?: () => void;
}) {
  const isVideo = mimeType.startsWith("video/");
  const shouldFetchBlob = isViewOnce || isVideo;
  const [blobSrc, setBlobSrc] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const onExpiredRef = useRef(onExpired);
  const inFlightFetchRef = useRef<{ key: string; promise: Promise<Blob> } | null>(
    null
  );

  useEffect(() => {
    onExpiredRef.current = onExpired;
  }, [onExpired]);

  useEffect(() => {
    if (!shouldFetchBlob) return;

    let cancelled = false;
    let objectUrl: string | null = null;
    const method = isViewOnce ? "POST" : "GET";
    const fetchKey = `${documentId}:${mimeType}:${method}`;
    if (!inFlightFetchRef.current || inFlightFetchRef.current.key !== fetchKey) {
      const promise = fetch(`/api/documents/${documentId}/view`, {
        method,
        credentials: "include",
        cache: "no-store",
      }).then(async (res) => {
        if (res.status === 403 || res.status === 404) {
          const err = new Error("VIEW_EXPIRED");
          err.name = "ViewExpiredError";
          throw err;
        }
        if (!res.ok) throw new Error("Failed to load preview");
        return res.blob();
      });
      inFlightFetchRef.current = { key: fetchKey, promise };
    }

    inFlightFetchRef.current.promise
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobSrc(objectUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof Error && err.name === "ViewExpiredError") {
          onExpiredRef.current?.();
        } else {
          setLoadFailed(true);
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [documentId, isViewOnce, mimeType, shouldFetchBlob]);

  const src = shouldFetchBlob ? blobSrc : `/api/documents/${documentId}/view`;

  return (
    <div className="tv-card overflow-hidden">
      {loadFailed ? (
        <div className="p-8 text-center text-[13px] text-[#DC2626]">
          Could not load document preview
        </div>
      ) : !src ? (
        <div className="p-8 text-center text-[12px] text-[#667085]">
          Loading preview...
        </div>
      ) : mimeType.startsWith("image/") ? (
        <div className="flex justify-center bg-[#F3F4F6] p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={title}
            onError={() => onExpiredRef.current?.()}
            className="max-h-[600px] rounded object-contain"
          />
        </div>
      ) : isVideo ? (
        <div className="flex justify-center bg-[#111111] p-4">
          <video
            src={src}
            controls
            playsInline
            preload="metadata"
            controlsList="nodownload"
            onContextMenu={(e) => e.preventDefault()}
            onError={() => onExpiredRef.current?.()}
            className="max-h-[600px] w-full max-w-4xl rounded bg-black"
          >
            Your browser does not support inline video playback.
          </video>
        </div>
      ) : mimeType === "application/pdf" ? (
        <iframe
          title={title}
          src={src}
          className="h-[600px] w-full bg-white"
        />
      ) : (
        <iframe
          sandbox=""
          title={title}
          src={src}
          className="h-[520px] w-full bg-white"
        />
      )}
    </div>
  );
}

export function OfficePreviewToolbar({
  isPptx,
  slideDims,
  loading,
  renderError,
  fitWidth,
  currentSlide,
  totalSlides,
  onToggleFitWidth,
  onPrevSlide,
  onNextSlide,
}: {
  isPptx: boolean;
  slideDims: SlideDimensions;
  loading: boolean;
  renderError: boolean;
  fitWidth: boolean;
  currentSlide: number;
  totalSlides: number;
  onToggleFitWidth: () => void;
  onPrevSlide: () => void;
  onNextSlide: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-panel-elevated)]/60 px-4 py-2.5">
      <div className="text-xs text-[var(--text-secondary)]">
        {isPptx
          ? `Presentation Preview (${slideDims.widthPx}×${slideDims.heightPx}px)`
          : "Spreadsheet Preview (rendered locally in browser)"}
      </div>

      {isPptx && !loading && !renderError && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleFitWidth}
            className={fitWidth ? "dash-pill-teal text-xs" : "dash-pill text-xs"}
          >
            Fit width
          </button>

          {totalSlides > 0 && (
            <>
              <button
                type="button"
                disabled={currentSlide <= 0}
                onClick={onPrevSlide}
                className="dash-pill text-xs"
              >
                Previous
              </button>
              <span className="tabular-nums text-xs text-[var(--text-secondary)]">
                Slide {currentSlide + 1} / {totalSlides}
              </span>
              <button
                type="button"
                disabled={currentSlide >= totalSlides - 1}
                onClick={onNextSlide}
                className="dash-pill text-xs"
              >
                Next
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function OfficePreviewViewport({
  isPptx,
  isXlsx,
  fitWidth,
  containerWidth,
  slideDims,
  loading,
  renderError,
  outerViewportRef,
  shadowHostRef,
}: {
  isPptx: boolean;
  isXlsx: boolean;
  fitWidth: boolean;
  containerWidth: number;
  slideDims: SlideDimensions;
  loading: boolean;
  renderError: boolean;
  outerViewportRef: RefObject<HTMLDivElement | null>;
  shadowHostRef: RefObject<HTMLDivElement | null>;
}) {
  const pptxScale =
    isPptx && fitWidth ? computeFitScale(containerWidth, slideDims.widthPx) : 1;
  const scaledHeightPx = Math.max(240, Math.round(slideDims.heightPx * pptxScale));
  const pptxOverflow = fitWidth ? "overflow-hidden" : "overflow-auto";
  const viewportClass = isXlsx
    ? "h-[600px] overflow-hidden bg-white"
    : `${pptxOverflow} bg-[#E2E8F0]`;

  const stageStyle = isPptx
    ? {
        width: `${slideDims.widthPx}px`,
        height: `${slideDims.heightPx}px`,
        transform: `scale(${pptxScale})`,
        transformOrigin: "top left",
      }
    : { width: "100%", height: "600px" };

  return (
    <div
      ref={outerViewportRef}
      className={`relative w-full ${viewportClass}`}
      style={isPptx ? { height: `${scaledHeightPx}px` } : undefined}
    >
      {loading && (
        <div
          aria-label="Loading preview"
          className="absolute inset-0 z-10 space-y-3 bg-[var(--bg-panel)] p-6"
        >
          <div className="h-6 w-1/3 rounded bg-[var(--bg-panel-elevated)]" />
          <div className="h-full max-h-[480px] w-full rounded-lg bg-[var(--bg-panel-elevated)]/60" />
        </div>
      )}

      {renderError && !loading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--bg-panel)] p-8 text-center text-sm text-[var(--accent-red)]">
          Could not render this file
        </div>
      )}

      <div
        data-testid="preview-scale-stage"
        data-slide-width={isPptx ? slideDims.widthPx : undefined}
        data-slide-height={isPptx ? slideDims.heightPx : undefined}
        style={stageStyle}
      >
        <div ref={shadowHostRef} className="h-full w-full" />
      </div>
    </div>
  );
}
