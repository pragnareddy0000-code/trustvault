"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  collectExcelShadowCss,
  getSlideElements,
  PPTX_SHADOW_RESET,
  renderPptxDocument,
  renderXlsxDocument,
  SHADOW_FONT_FACES,
  type ExcelPreviewInstance,
  type PptxPreviewInstance,
} from "./officeDom";
import type { SlideDimensions } from "./pptxLayout";

function fetchViewBuffer(documentId: string, isViewOnce: boolean): Promise<ArrayBuffer> {
  return fetch(`/api/documents/${documentId}/view`, {
    method: isViewOnce ? "POST" : "GET",
    credentials: "include",
    cache: "no-store",
  }).then(async (res) => {
    if (res.status === 403 || res.status === 404) {
      const expiredErr = new Error("VIEW_EXPIRED");
      expiredErr.name = "ViewExpiredError";
      throw expiredErr;
    }
    if (!res.ok) {
      throw new Error("Fetch rejected");
    }
    return res.arrayBuffer();
  });
}

function mountShadowContainer(
  host: HTMLDivElement | null,
  shadowRootRef: { current: ShadowRoot | null },
  mountElRef: { current: HTMLDivElement | null },
  mode: "pptx" | "xlsx",
  dims?: SlideDimensions
): HTMLDivElement | null {
  if (!host) return null;
  if (!shadowRootRef.current) {
    shadowRootRef.current = host.attachShadow({ mode: "open" });
  }
  const shadow = shadowRootRef.current;
  shadow.replaceChildren();

  const styleEl = document.createElement("style");
  styleEl.textContent =
    mode === "pptx"
      ? PPTX_SHADOW_RESET
      : `${SHADOW_FONT_FACES}\n:host { all: initial; display: block; width: 100%; height: 600px; background: #fff; font-family: "Carlito", "Calibri", "Liberation Sans", Arial, sans-serif; }\n.x-spreadsheet-editor { display: none !important; }\n${collectExcelShadowCss()}`;
  shadow.appendChild(styleEl);

  const mount = document.createElement("div");
  if (mode === "pptx" && dims) {
    mount.style.width = `${dims.widthPx}px`;
    mount.style.height = `${dims.heightPx}px`;
    mount.style.position = "relative";
    mount.style.overflow = "hidden";
  } else {
    mount.style.width = "100%";
    mount.style.height = "600px";
    mount.style.overflow = "auto";
    mount.style.background = "#ffffff";
  }
  shadow.appendChild(mount);
  mountElRef.current = mount;
  return mount;
}

export function useOfficePreview(params: {
  documentId: string;
  mimeType: string;
  isPptx: boolean;
  isXlsx: boolean;
  isOfficeClient: boolean;
  hasStoredObject: boolean;
  isViewOnce: boolean;
  onViewExpired?: () => void;
}) {
  const {
    documentId,
    mimeType,
    isPptx,
    isXlsx,
    isOfficeClient,
    hasStoredObject,
    isViewOnce,
    onViewExpired,
  } = params;

  const onViewExpiredRef = useRef(onViewExpired);
  const outerViewportRef = useRef<HTMLDivElement | null>(null);
  const shadowHostRef = useRef<HTMLDivElement | null>(null);
  const shadowRootRef = useRef<ShadowRoot | null>(null);
  const mountElRef = useRef<HTMLDivElement | null>(null);
  const inFlightRef = useRef<{ key: string; promise: Promise<ArrayBuffer> } | null>(null);
  const bufferRef = useRef<ArrayBuffer | null>(null);
  const activeInstanceRef = useRef<PptxPreviewInstance | ExcelPreviewInstance | null>(null);

  const [loading, setLoading] = useState<boolean>(hasStoredObject && isOfficeClient);
  const [renderError, setRenderError] = useState<boolean>(false);
  const [fitWidth, setFitWidth] = useState<boolean>(true);
  const [currentSlide, setCurrentSlide] = useState<number>(0);
  const [totalSlides, setTotalSlides] = useState<number>(0);
  const [slideDims, setSlideDims] = useState<SlideDimensions>({
    widthPx: 960,
    heightPx: 540,
    widthPt: 720,
    heightPt: 405,
  });
  const [containerWidth, setContainerWidth] = useState<number>(960);

  useEffect(() => {
    onViewExpiredRef.current = onViewExpired;
  }, [onViewExpired]);

  const applySlidePagination = useCallback((slideIdx: number) => {
    const mount = mountElRef.current;
    if (!mount) return;
    const slides = getSlideElements(mount);
    if (slides.length === 0) return;

    const bounded = Math.max(0, Math.min(slideIdx, slides.length - 1));
    slides.forEach((el, idx) => {
      el.style.display = idx === bounded ? "block" : "none";
    });
    setCurrentSlide(bounded);
    setTotalSlides(slides.length);
  }, []);

  const renderOfficeBuffer = useCallback(
    async (buffer: ArrayBuffer, slideIndexToShow: number) => {
      activeInstanceRef.current?.destroy?.();
      activeInstanceRef.current = null;

      if (isPptx) {
        await renderPptxDocument({
          buffer,
          createMount: (dims) =>
            mountShadowContainer(shadowHostRef.current, shadowRootRef, mountElRef, "pptx", dims),
          setInstance: (inst) => {
            activeInstanceRef.current = inst;
          },
          setSlideDims,
          setTotalSlides,
          applyPagination: applySlidePagination,
          slideIndexToShow,
        });
        return;
      }

      if (isXlsx) {
        await renderXlsxDocument({
          buffer,
          createMount: () =>
            mountShadowContainer(shadowHostRef.current, shadowRootRef, mountElRef, "xlsx"),
          setInstance: (inst) => {
            activeInstanceRef.current = inst;
          },
        });
      }
    },
    [applySlidePagination, isPptx, isXlsx]
  );

  const renderOfficeRef = useRef(renderOfficeBuffer);
  useEffect(() => {
    renderOfficeRef.current = renderOfficeBuffer;
  }, [renderOfficeBuffer]);

  useEffect(() => {
    const el = outerViewportRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el.clientWidth > 0) setContainerWidth(el.clientWidth);
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!hasStoredObject || !isOfficeClient) return;

    const fetchKey = `${documentId}:${mimeType}:${isViewOnce ? "post" : "get"}`;
    let cancelled = false;

    if (!inFlightRef.current || inFlightRef.current.key !== fetchKey) {
      bufferRef.current = null;
      const promise = fetchViewBuffer(documentId, isViewOnce).then((buf) => {
        bufferRef.current = buf;
        return buf;
      });
      inFlightRef.current = { key: fetchKey, promise };
    }

    (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      setRenderError(false);
      try {
        const buffer = bufferRef.current ?? (await inFlightRef.current!.promise);
        if (!cancelled) await renderOfficeRef.current(buffer, 0);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof Error && err.name === "ViewExpiredError") {
          onViewExpiredRef.current?.();
        } else {
          setRenderError(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [documentId, hasStoredObject, isOfficeClient, isViewOnce, mimeType]);

  useEffect(() => {
    return () => {
      activeInstanceRef.current?.destroy?.();
      activeInstanceRef.current = null;
    };
  }, []);

  function handlePrevSlide() {
    if (currentSlide > 0) applySlidePagination(currentSlide - 1);
  }

  function handleNextSlide() {
    if (currentSlide < totalSlides - 1) applySlidePagination(currentSlide + 1);
  }

  return {
    outerViewportRef,
    shadowHostRef,
    loading,
    renderError,
    fitWidth,
    setFitWidth,
    currentSlide,
    totalSlides,
    slideDims,
    containerWidth,
    handlePrevSlide,
    handleNextSlide,
  };
}
