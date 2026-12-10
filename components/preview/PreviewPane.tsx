"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  computeFitScale,
  inspectPptxPackage,
  mapOfficeFontFamily,
  type ParsedPptxPackageInfo,
  type SlideDimensions,
  type XmlPicSpec,
} from "./pptxLayout";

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
]);

interface PptxPreviewInstance {
  preview: (data: ArrayBuffer) => Promise<unknown> | unknown;
  destroy?: () => void;
  slideCount?: number;
}

interface ExcelPreviewInstance {
  preview: (data: ArrayBuffer) => Promise<unknown>;
  destroy?: () => void;
}

export interface PreviewPaneProps {
  documentId: string;
  mimeType: string;
  title: string;
  canDownload: boolean;
  hasStoredObject?: boolean;
  onViewExpired?: () => void;
}

const SHADOW_FONT_FACES = `
@font-face {
  font-family: "Calibri";
  src: local("Calibri"), local("Carlito"), local("Liberation Sans"), local("Arimo"), local("Arial");
  font-display: swap;
}
@font-face {
  font-family: "Calibri Light";
  src: local("Calibri Light"), local("Carlito"), local("Liberation Sans"), local("Arimo"), local("Arial");
  font-display: swap;
}
@font-face {
  font-family: "Arial";
  src: local("Arial"), local("Liberation Sans"), local("Arimo");
  font-display: swap;
}
@font-face {
  font-family: "Times New Roman";
  src: local("Times New Roman"), local("Tinos"), local("Liberation Serif");
  font-display: swap;
}
@font-face {
  font-family: "Cambria";
  src: local("Cambria"), local("Caladea"), local("Liberation Serif");
  font-display: swap;
}
@font-face {
  font-family: "Consolas";
  src: local("Consolas"), local("Cousine"), local("Liberation Mono"), local("Courier New");
  font-display: swap;
}
`;

const PPTX_SHADOW_RESET = `
${SHADOW_FONT_FACES}
:host {
  all: initial;
  display: block;
  font-family: "Carlito", "Calibri", "Liberation Sans", "Arimo", Arial, sans-serif;
}
*, *::before, *::after {
  box-sizing: content-box;
}
img {
  max-width: none !important;
  max-height: none !important;
  display: inline;
  vertical-align: baseline;
}
svg {
  display: inline;
  vertical-align: baseline;
  overflow: visible;
}
p, h1, h2, h3, h4, div, span {
  margin: 0;
  padding: 0;
}
table {
  border-collapse: collapse;
  border-spacing: 0;
}
a {
  pointer-events: none;
  text-decoration: none;
}
.pptx-preview-wrapper {
  background: transparent !important;
  margin: 0 !important;
  padding: 0 !important;
  overflow: visible !important;
}
.pptx-preview-slide-wrapper {
  position: relative !important;
  overflow: hidden !important;
  margin: 0 !important;
  padding: 0 !important;
}
.slide-background { z-index: 0 !important; }
.slide-master-wrapper { z-index: 1 !important; pointer-events: none; }
.slide-layout-wrapper { z-index: 2 !important; pointer-events: none; }
.slide-wrapper { z-index: 3 !important; }
`;

function collectExcelShadowCss(): string {
  const chunks: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = sheet.cssRules;
      for (const rule of Array.from(rules)) {
        if (rule.cssText.includes("x-spreadsheet")) {
          chunks.push(rule.cssText);
        }
      }
    } catch {
      // Skip cross-origin stylesheets if any
    }
  }
  return chunks.join("\n");
}

function stripUnsafeNodesAndMapFonts(root: HTMLElement) {
  root.querySelectorAll("script, iframe[srcdoc], object, embed").forEach((el) =>
    el.remove()
  );

  root.querySelectorAll("*").forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith("on")) {
        el.removeAttribute(attr.name);
      } else if (
        (name === "href" || name === "src" || name === "xlink:href") &&
        val.startsWith("javascript:")
      ) {
        el.removeAttribute(attr.name);
      }
    }

    if (el instanceof HTMLAnchorElement) {
      el.removeAttribute("href");
      el.style.pointerEvents = "none";
    }

    if (el instanceof HTMLElement && el.style.fontFamily) {
      el.style.fontFamily = mapOfficeFontFamily(el.style.fontFamily);
    }
  });
}

function applyXmlSpecToPicContainer(
  img: HTMLImageElement,
  spec: XmlPicSpec | undefined
) {
  // Fix pptx-preview's V(t) bug: attributes width/height without style.width/height,
  // and top: undefinedpx when <a:srcRect> is absent.
  img.style.maxWidth = "none";
  img.style.maxHeight = "none";
  img.style.display = "block";
  img.style.position = "absolute";

  const clipBox = img.parentElement;
  const outerBox = clipBox?.parentElement;

  if (spec) {
    if (outerBox) {
      outerBox.style.position = "absolute";
      outerBox.style.left = `${spec.xPt}px`;
      outerBox.style.top = `${spec.yPt}px`;

      const transforms: string[] = [];
      if (spec.flipH) transforms.push("scaleX(-1)");
      if (spec.flipV) transforms.push("scaleY(-1)");
      if (spec.rotateDeg) transforms.push(`rotate(${spec.rotateDeg}deg)`);
      if (transforms.length > 0) {
        outerBox.style.transformOrigin = "center center";
        outerBox.style.transform = transforms.join(" ");
      }
    }

    if (clipBox) {
      clipBox.style.position = "absolute";
      clipBox.style.left = "0px";
      clipBox.style.top = "0px";
      clipBox.style.width = `${spec.wPt}px`;
      clipBox.style.height = `${spec.hPt}px`;
      clipBox.style.overflow = "hidden";
    }

    const r = spec.srcRect;
    const wDenom = r ? Math.max(0.01, 1 - r.l - r.r) : 1;
    const hDenom = r ? Math.max(0.01, 1 - r.t - r.b) : 1;
    const fullW = spec.wPt / wDenom;
    const fullH = spec.hPt / hDenom;
    const leftPx = r ? -fullW * r.l : 0;
    const topPx = r ? -fullH * r.t : 0;

    img.style.width = `${fullW}px`;
    img.style.height = `${fullH}px`;
    img.style.left = `${leftPx}px`;
    img.style.top = `${topPx}px`;
    return;
  }

  // Fallback attribute-to-style sync when no matching XML spec was resolved
  const attrW = Number.parseFloat(img.getAttribute("width") || "0");
  const attrH = Number.parseFloat(img.getAttribute("height") || "0");
  if (attrW > 0) img.style.width = `${attrW}px`;
  if (attrH > 0) img.style.height = `${attrH}px`;
  if (!img.style.left || img.style.left.includes("undefined")) {
    img.style.left = "0px";
  }
  if (!img.style.top || img.style.top.includes("undefined")) {
    img.style.top = "0px";
  }
  if (clipBox) {
    clipBox.style.overflow = "hidden";
  }
}

function postProcessSlideDom(
  slideEl: HTMLElement,
  dimensions: SlideDimensions,
  spec: ParsedPptxPackageInfo["slideSpecs"][number] | undefined
) {
  slideEl.style.position = "relative";
  slideEl.style.overflow = "hidden";
  slideEl.style.width = `${dimensions.widthPx}px`;
  slideEl.style.height = `${dimensions.heightPx}px`;
  slideEl.style.margin = "0";
  slideEl.style.padding = "0";

  if (!spec) {
    slideEl.querySelectorAll("img").forEach((img) => {
      applyXmlSpecToPicContainer(img, undefined);
    });
    return;
  }

  const layerPairs: Array<[string, XmlPicSpec[]]> = [
    [".slide-master-wrapper", spec.masterPics],
    [".slide-layout-wrapper", spec.layoutPics],
    [".slide-wrapper", spec.slidePics],
  ];

  for (const [selector, picSpecs] of layerPairs) {
    const layerEl = slideEl.querySelector<HTMLElement>(selector);
    if (!layerEl) continue;

    // Ensure the internal point-to-px transform uses exact slideWidth / slideWidthPt
    const exactScale = dimensions.widthPx / dimensions.widthPt;
    layerEl.style.width = `${dimensions.widthPt}px`;
    layerEl.style.height = `${dimensions.heightPt}px`;
    layerEl.style.transformOrigin = "0 0";
    layerEl.style.transform = `scale(${exactScale})`;

    const imgs = Array.from(layerEl.querySelectorAll("img"));
    const usedIndices = new Set<number>();

    imgs.forEach((img, domIdx) => {
      let matchedIdx = -1;
      for (let i = 0; i < picSpecs.length; i++) {
        if (usedIndices.has(i)) continue;
        const target = picSpecs[i].mediaTarget;
        const dataUri = target ? spec.mediaDataUris.get(target) : undefined;
        if (dataUri && img.src === dataUri) {
          matchedIdx = i;
          break;
        }
      }
      if (matchedIdx === -1 && domIdx < picSpecs.length && !usedIndices.has(domIdx)) {
        matchedIdx = domIdx;
      }
      if (matchedIdx !== -1) {
        usedIndices.add(matchedIdx);
      }
      applyXmlSpecToPicContainer(
        img,
        matchedIdx !== -1 ? picSpecs[matchedIdx] : undefined
      );
    });
  }
}

function getSlideElements(root: ParentNode): HTMLElement[] {
  const wrappers = Array.from(
    root.querySelectorAll<HTMLElement>(".pptx-preview-slide-wrapper")
  );
  if (wrappers.length > 0) return wrappers;

  const wrapperRoot = root.querySelector<HTMLElement>(".pptx-preview-wrapper");
  if (wrapperRoot) {
    return Array.from(wrapperRoot.children).filter(
      (c): c is HTMLElement => c instanceof HTMLElement
    );
  }
  return [];
}

async function renderPptxFallbackInShadow(
  mountEl: HTMLElement,
  buffer: ArrayBuffer,
  pkgInfo: ParsedPptxPackageInfo
): Promise<number> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(buffer);
  const { widthPx, heightPx, widthPt, heightPt } = pkgInfo.dimensions;
  const scale = widthPx / widthPt;

  const slideNames = Object.keys(zip.files)
    .map((name) => {
      const m = /^ppt\/slides\/slide(\d+)\.xml$/i.exec(name);
      return m ? { name, num: Number.parseInt(m[1], 10) } : null;
    })
    .filter((v): v is { name: string; num: number } => v !== null)
    .sort((a, b) => a.num - b.num);

  if (slideNames.length === 0) return 0;

  mountEl.replaceChildren();
  const wrapper = document.createElement("div");
  wrapper.className = "pptx-preview-wrapper";
  wrapper.style.width = `${widthPx}px`;
  mountEl.appendChild(wrapper);

  const parser = new DOMParser();

  for (let idx = 0; idx < slideNames.length; idx++) {
    const { name, num } = slideNames[idx];
    const xml = await zip.files[name].async("text");
    const doc = parser.parseFromString(xml, "application/xml");
    const spec = pkgInfo.slideSpecs[idx];

    const slideCard = document.createElement("div");
    slideCard.className = `pptx-preview-slide-wrapper pptx-preview-slide-wrapper-${idx}`;
    slideCard.style.position = "relative";
    slideCard.style.overflow = "hidden";
    slideCard.style.width = `${widthPx}px`;
    slideCard.style.height = `${heightPx}px`;
    slideCard.style.background = "#ffffff";
    slideCard.style.color = "#0f172a";

    const renderPicsIntoLayer = (
      className: string,
      pics: XmlPicSpec[],
      zIndex: number
    ) => {
      const layer = document.createElement("div");
      layer.className = className;
      layer.style.position = "absolute";
      layer.style.left = "0";
      layer.style.top = "0";
      layer.style.width = `${widthPt}px`;
      layer.style.height = `${heightPt}px`;
      layer.style.transformOrigin = "0 0";
      layer.style.transform = `scale(${scale})`;
      layer.style.zIndex = String(zIndex);

      for (const p of pics) {
        const uri = p.mediaTarget ? spec?.mediaDataUris.get(p.mediaTarget) : null;
        if (!uri) continue;
        const outer = document.createElement("div");
        const clip = document.createElement("div");
        const img = document.createElement("img");
        img.src = uri;
        img.alt = "";
        clip.appendChild(img);
        outer.appendChild(clip);
        applyXmlSpecToPicContainer(img, p);
        layer.appendChild(outer);
      }
      slideCard.appendChild(layer);
    };

    if (spec) {
      renderPicsIntoLayer("slide-master-wrapper", spec.masterPics, 1);
      renderPicsIntoLayer("slide-layout-wrapper", spec.layoutPics, 2);
      renderPicsIntoLayer("slide-wrapper", spec.slidePics, 3);
    }

    const textLayer = document.createElement("div");
    textLayer.style.position = "relative";
    textLayer.style.zIndex = "4";
    textLayer.style.padding = "36px 48px";
    textLayer.style.boxSizing = "border-box";
    textLayer.style.width = "100%";
    textLayer.style.height = "100%";

    const shapes = Array.from(doc.getElementsByTagName("p:sp"));
    for (const sp of shapes) {
      const ph = sp.getElementsByTagName("p:ph")[0];
      const phType = ph?.getAttribute("type") ?? "";
      const isTitle =
        phType === "title" || phType === "ctrTitle" || phType === "subTitle";

      const paragraphs = Array.from(sp.getElementsByTagName("a:p"));
      for (const p of paragraphs) {
        const runs = Array.from(p.getElementsByTagName("a:t"))
          .map((t) => t.textContent ?? "")
          .join("")
          .trim();
        if (!runs) continue;
        const el = document.createElement(isTitle ? "h2" : "p");
        el.textContent = runs;
        el.style.margin = "0 0 10px 0";
        el.style.fontSize = isTitle ? (phType === "subTitle" ? "18px" : "26px") : "16px";
        el.style.fontWeight = isTitle ? "700" : "400";
        el.style.textAlign = isTitle ? "center" : "left";
        textLayer.appendChild(el);
      }
    }

    if (textLayer.children.length === 0 && !spec?.slidePics.length) {
      const note = document.createElement("p");
      note.textContent = `Slide ${num}`;
      note.style.color = "#64748b";
      textLayer.appendChild(note);
    }

    slideCard.appendChild(textLayer);
    wrapper.appendChild(slideCard);
  }

  return slideNames.length;
}

export default function PreviewPane({
  documentId,
  mimeType,
  title,
  canDownload,
  hasStoredObject = true,
  onViewExpired,
}: PreviewPaneProps) {
  const isPptx = mimeType === PPTX_MIME;
  const isXlsx = mimeType === XLSX_MIME;
  const isOfficeClient = isPptx || isXlsx;
  const isNativeInline = NATIVE_INLINE_MIMES.has(mimeType);

  const onViewExpiredRef = useRef(onViewExpired);
  onViewExpiredRef.current = onViewExpired;

  const outerViewportRef = useRef<HTMLDivElement | null>(null);
  const shadowHostRef = useRef<HTMLDivElement | null>(null);
  const shadowRootRef = useRef<ShadowRoot | null>(null);
  const mountElRef = useRef<HTMLDivElement | null>(null);

  // Single-fetch guard across React Strict Mode mount/remount
  const inFlightRef = useRef<{
    key: string;
    promise: Promise<ArrayBuffer>;
  } | null>(null);
  const bufferRef = useRef<ArrayBuffer | null>(null);
  const activeInstanceRef = useRef<
    PptxPreviewInstance | ExcelPreviewInstance | null
  >(null);

  const [loading, setLoading] = useState<boolean>(
    hasStoredObject && isOfficeClient
  );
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

  const ensureShadowMount = useCallback(
    (mode: "pptx" | "xlsx", dims?: SlideDimensions): HTMLDivElement | null => {
      const host = shadowHostRef.current;
      if (!host) return null;

      if (!shadowRootRef.current) {
        shadowRootRef.current = host.attachShadow({ mode: "open" });
      }
      const shadow = shadowRootRef.current;
      shadow.replaceChildren();

      const styleEl = document.createElement("style");
      if (mode === "pptx") {
        styleEl.textContent = PPTX_SHADOW_RESET;
      } else {
        const excelCss = collectExcelShadowCss();
        styleEl.textContent = `
          ${SHADOW_FONT_FACES}
          :host { all: initial; display: block; width: 100%; height: 600px; background: #fff; font-family: "Carlito", "Calibri", "Liberation Sans", Arial, sans-serif; }
          .x-spreadsheet-editor { display: none !important; }
          ${excelCss}
        `;
      }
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
    },
    []
  );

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
      if (
        activeInstanceRef.current &&
        typeof activeInstanceRef.current.destroy === "function"
      ) {
        activeInstanceRef.current.destroy();
      }
      activeInstanceRef.current = null;

      if (isPptx) {
        const pkgInfo = await inspectPptxPackage(buffer.slice(0));
        setSlideDims(pkgInfo.dimensions);

        const mount = ensureShadowMount("pptx", pkgInfo.dimensions);
        if (!mount) return;

        const pptxMod = (await import("pptx-preview")) as unknown as {
          init: (
            el: HTMLElement,
            options: Record<string, unknown>
          ) => PptxPreviewInstance;
        };

        // Always render at true <p:sldSz> px dimensions, then scale cleanly via CSS transform
        const previewer = pptxMod.init(mount, {
          width: pkgInfo.dimensions.widthPx,
          height: pkgInfo.dimensions.heightPx,
          mode: "list",
        });
        activeInstanceRef.current = previewer;
        await previewer.preview(buffer.slice(0));

        let slides = getSlideElements(mount);
        const hasValidSlideBoxes =
          slides.length > 0 &&
          slides.some((s) => {
            const h = Number.parseFloat(s.style.height || "0");
            return Number.isFinite(h) && h > 10;
          });

        if (!hasValidSlideBoxes) {
          if (typeof previewer.destroy === "function") {
            previewer.destroy();
          }
          activeInstanceRef.current = null;
          const fallbackCount = await renderPptxFallbackInShadow(
            mount,
            buffer.slice(0),
            pkgInfo
          );
          if (fallbackCount === 0) {
            throw new Error("No slides found in presentation");
          }
          slides = getSlideElements(mount);
        }

        slides.forEach((slideEl, idx) => {
          postProcessSlideDom(
            slideEl,
            pkgInfo.dimensions,
            pkgInfo.slideSpecs[idx]
          );
        });
        stripUnsafeNodesAndMapFonts(mount);

        setTotalSlides(slides.length);
        if (slides.length > 0) {
          applySlidePagination(
            Math.max(0, Math.min(slideIndexToShow, slides.length - 1))
          );
        }
        return;
      }

      if (isXlsx) {
        await import("@js-preview/excel/lib/index.css");
        const mount = ensureShadowMount("xlsx");
        if (!mount) return;

        const excelMod = (await import("@js-preview/excel")) as unknown as {
          default: {
            init: (
              el: HTMLElement,
              options?: Record<string, unknown>
            ) => ExcelPreviewInstance;
          };
        };

        const previewer = excelMod.default.init(mount, {
          minColLength: 0,
          minRowLength: 0,
          showContextmenu: false,
        });
        activeInstanceRef.current = previewer;
        await previewer.preview(buffer.slice(0));
        stripUnsafeNodesAndMapFonts(mount);
      }
    },
    [applySlidePagination, ensureShadowMount, isPptx, isXlsx]
  );

  const renderOfficeRef = useRef(renderOfficeBuffer);
  renderOfficeRef.current = renderOfficeBuffer;

  // Observe available viewport width for responsive uniform scaling
  useEffect(() => {
    const el = outerViewportRef.current;
    if (!el) return;

    const updateWidth = () => {
      if (el.clientWidth > 0) {
        setContainerWidth(el.clientWidth);
      }
    };
    updateWidth();

    const observer = new ResizeObserver(() => {
      updateWidth();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Single-fetch effect sharing one in-flight promise across Strict Mode remounts
  useEffect(() => {
    if (!hasStoredObject || !isOfficeClient) {
      return;
    }

    const fetchKey = `${documentId}:${mimeType}`;
    let cancelled = false;
    setLoading(true);
    setRenderError(false);

    if (!inFlightRef.current || inFlightRef.current.key !== fetchKey) {
      bufferRef.current = null;
      const promise = fetch(`/api/documents/${documentId}/view`, {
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
        const buf = await res.arrayBuffer();
        bufferRef.current = buf;
        return buf;
      });
      inFlightRef.current = { key: fetchKey, promise };
    }

    (async () => {
      try {
        const buffer =
          bufferRef.current ?? (await inFlightRef.current!.promise);
        if (!cancelled) {
          await renderOfficeRef.current(buffer, 0);
        }
      } catch (err) {
        if (!cancelled) {
          if (err instanceof Error && err.name === "ViewExpiredError") {
            onViewExpiredRef.current?.();
          } else {
            setRenderError(true);
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [documentId, hasStoredObject, isOfficeClient, mimeType]);

  // Clean up renderer on unmount
  useEffect(() => {
    return () => {
      if (
        activeInstanceRef.current &&
        typeof activeInstanceRef.current.destroy === "function"
      ) {
        activeInstanceRef.current.destroy();
      }
      activeInstanceRef.current = null;
    };
  }, []);

  function handlePrevSlide() {
    if (currentSlide <= 0) return;
    applySlidePagination(currentSlide - 1);
  }

  function handleNextSlide() {
    if (currentSlide >= totalSlides - 1) return;
    applySlidePagination(currentSlide + 1);
  }

  if (!hasStoredObject) {
    return (
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 text-xs text-amber-200">
        This record was migrated from an earlier database table and does not
        have a file stored in Neon Object Storage. Upload a new copy under{" "}
        <strong>My Documents</strong> to preview or download it.
      </div>
    );
  }

  if (isNativeInline) {
    return (
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
        <div className="border-b border-slate-800 px-4 py-2 text-xs text-slate-400">
          Inline Preview (streamed through TrustVault server)
        </div>
        {mimeType.startsWith("image/") ? (
          <div className="flex justify-center bg-slate-950 p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/documents/${documentId}/view`}
              alt={title}
              onError={() => onViewExpiredRef.current?.()}
              className="max-h-[600px] rounded object-contain"
            />
          </div>
        ) : mimeType === "application/pdf" ? (
          <iframe
            title={title}
            src={`/api/documents/${documentId}/view`}
            className="h-[600px] w-full bg-white"
          />
        ) : (
          <iframe
            sandbox=""
            title={title}
            src={`/api/documents/${documentId}/view`}
            className="h-[520px] w-full bg-white"
          />
        )}
      </div>
    );
  }

  if (!isOfficeClient) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-300">
        <div className="font-medium text-white">Preview not available</div>
        <p className="mt-1 text-xs text-slate-400">
          Inline preview is not supported for <code>{mimeType}</code>.{" "}
          {canDownload
            ? "Use the Download button above to open this file locally."
            : "You have view-only access; download permission is required for this file type."}
        </p>
      </div>
    );
  }

  const pptxScale = isPptx
    ? fitWidth
      ? computeFitScale(containerWidth, slideDims.widthPx)
      : 1
    : 1;
  const scaledHeightPx = Math.max(
    240,
    Math.round(slideDims.heightPx * pptxScale)
  );

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-2.5">
        <div className="text-xs text-slate-400">
          {isPptx
            ? `Presentation Preview (${slideDims.widthPx}×${slideDims.heightPx}px)`
            : "Spreadsheet Preview (rendered locally in browser)"}
        </div>

        {isPptx && !loading && !renderError && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFitWidth((prev) => !prev)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                fitWidth
                  ? "border-sky-500/50 bg-sky-500/15 text-sky-300"
                  : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
              }`}
            >
              Fit width
            </button>

            {totalSlides > 0 && (
              <>
                <button
                  type="button"
                  disabled={currentSlide <= 0}
                  onClick={handlePrevSlide}
                  className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="text-xs text-slate-400">
                  Slide {currentSlide + 1} / {totalSlides}
                </span>
                <button
                  type="button"
                  disabled={currentSlide >= totalSlides - 1}
                  onClick={handleNextSlide}
                  className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                >
                  Next
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div
        ref={outerViewportRef}
        className={`relative w-full ${
          isXlsx
            ? "h-[600px] overflow-hidden bg-white"
            : fitWidth
              ? "overflow-hidden bg-slate-900"
              : "overflow-auto bg-slate-900"
        }`}
        style={isPptx ? { height: `${scaledHeightPx}px` } : undefined}
      >
        {loading && (
          <div
            aria-label="Loading preview"
            className="absolute inset-0 z-10 space-y-3 bg-slate-950 p-6"
          >
            <div className="h-6 w-1/3 animate-pulse rounded bg-slate-800" />
            <div className="h-full max-h-[480px] w-full animate-pulse rounded-lg bg-slate-900" />
          </div>
        )}

        {renderError && !loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950 p-8 text-center text-sm text-red-300">
            Could not render this file
          </div>
        )}

        <div
          data-testid="preview-scale-stage"
          data-slide-width={isPptx ? slideDims.widthPx : undefined}
          data-slide-height={isPptx ? slideDims.heightPx : undefined}
          style={
            isPptx
              ? {
                  width: `${slideDims.widthPx}px`,
                  height: `${slideDims.heightPx}px`,
                  transform: `scale(${pptxScale})`,
                  transformOrigin: "top left",
                }
              : {
                  width: "100%",
                  height: "600px",
                }
          }
        >
          <div ref={shadowHostRef} className="h-full w-full" />
        </div>
      </div>
    </div>
  );
}
