import {
  inspectPptxPackage,
  mapOfficeFontFamily,
  preparePptxPackageForPreview,
  type ParsedPptxPackageInfo,
  type ResolvedSlideBackground,
  type SlideDimensions,
  type XmlPicSpec,
} from "./pptxLayout";

export interface PptxPreviewInstance {
  preview: (data: ArrayBuffer) => Promise<unknown> | unknown;
  destroy?: () => void;
  slideCount?: number;
}

export interface ExcelPreviewInstance {
  preview: (data: ArrayBuffer) => Promise<unknown>;
  destroy?: () => void;
}

export const SHADOW_FONT_FACES = `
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

export const PPTX_SHADOW_RESET = `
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

export function collectExcelShadowCss(): string {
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

export function stripUnsafeNodesAndMapFonts(root: HTMLElement) {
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

function applyResolvedBackground(
  bgEl: HTMLElement,
  dimensions: SlideDimensions,
  background?: ResolvedSlideBackground
) {
  if (!background || background.type === "none") return;

  if (background.type === "solid") {
    bgEl.style.backgroundImage = "none";
    bgEl.style.backgroundColor = background.color;
    return;
  }

  if (background.type === "gradient") {
    bgEl.style.backgroundImage = background.css;
    bgEl.style.backgroundSize = "100% 100%";
    bgEl.style.backgroundRepeat = "no-repeat";
    return;
  }

  if (background.type === "image") {
    const r = background.fillRect;
    const l = r?.l ?? 0;
    const t = r?.t ?? 0;
    const right = r?.r ?? 0;
    const b = r?.b ?? 0;
    const posX = Math.round(dimensions.widthPx * l);
    const posY = Math.round(dimensions.heightPx * t);
    const sizeW = Math.max(1, Math.round(dimensions.widthPx * (1 - l - right)));
    const sizeH = Math.max(1, Math.round(dimensions.heightPx * (1 - t - b)));

    bgEl.style.backgroundImage = `url("${background.dataUri}")`;
    bgEl.style.backgroundSize = `${sizeW}px ${sizeH}px`;
    bgEl.style.backgroundPosition = `${posX}px ${posY}px`;
    bgEl.style.backgroundRepeat = "no-repeat";
    if (typeof background.alpha === "number") {
      bgEl.style.opacity = String(background.alpha);
    }
  }
}

function applyXmlSpecToPicContainer(
  img: HTMLImageElement,
  spec: XmlPicSpec | undefined
) {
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

export function postProcessSlideDom(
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

  if (spec?.background) {
    const bgEl = slideEl.querySelector<HTMLElement>(".slide-background");
    if (bgEl) {
      applyResolvedBackground(bgEl, dimensions, spec.background);
    }
  }

  if (!spec) {
    slideEl.querySelectorAll("img").forEach((img) => {
      if (!img.closest(".group") && !img.closest(".shape-wrapper")) {
        applyXmlSpecToPicContainer(img, undefined);
      }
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

    const exactScale = dimensions.widthPx / dimensions.widthPt;
    layerEl.style.width = `${dimensions.widthPt}px`;
    layerEl.style.height = `${dimensions.heightPt}px`;
    layerEl.style.transformOrigin = "0 0";
    layerEl.style.transform = `scale(${exactScale})`;

    // Normalize any nested group/shape <img> missing top/left (pptx-preview bug when clip is undefined)
    // and repair data:image/*; MIME URIs (e.g. .webp) produced by pptx-preview.
    const dataUriByBase64 = new Map<string, string>();
    for (const uri of spec.mediaDataUris.values()) {
      const commaIdx = uri.indexOf(",");
      if (commaIdx !== -1) {
        dataUriByBase64.set(uri.slice(commaIdx + 1), uri);
      }
    }

    layerEl.querySelectorAll("img").forEach((img) => {
      if (!img.style.left || img.style.left.includes("undefined")) {
        img.style.left = "0px";
      }
      if (!img.style.top || img.style.top.includes("undefined")) {
        img.style.top = "0px";
      }
      if (img.src.startsWith("data:image/*;")) {
        const b64 = img.src.split(",")[1];
        const repaired = b64 ? dataUriByBase64.get(b64) : undefined;
        if (repaired) img.src = repaired;
      }
    });

    // Only apply top-level <p:pic> specs to top-level pic images (never overwrite images inside .group or .shape-wrapper)
    const topLevelImgs = Array.from(layerEl.querySelectorAll("img")).filter(
      (img) =>
        !img.closest(".group") &&
        !img.closest(".shape-wrapper") &&
        !img.closest(".smart-chart-diagram")
    );
    const usedIndices = new Set<number>();

    topLevelImgs.forEach((img, domIdx) => {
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
      if (
        matchedIdx === -1 &&
        topLevelImgs.length === picSpecs.length &&
        domIdx < picSpecs.length &&
        !usedIndices.has(domIdx)
      ) {
        matchedIdx = domIdx;
      }
      if (matchedIdx !== -1) {
        usedIndices.add(matchedIdx);
        const target = picSpecs[matchedIdx].mediaTarget;
        const dataUri = target ? spec.mediaDataUris.get(target) : undefined;
        if (
          dataUri &&
          (!img.getAttribute("src") ||
            img.getAttribute("src") === "undefined" ||
            img.src.endsWith("/undefined"))
        ) {
          img.src = dataUri;
        }
      }
      applyXmlSpecToPicContainer(
        img,
        matchedIdx !== -1 ? picSpecs[matchedIdx] : undefined
      );
    });
  }
}

export function getSlideElements(root: ParentNode): HTMLElement[] {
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

function reorderRenderedSlidesBySldIdLst(
  mount: HTMLElement,
  pkgInfo: ParsedPptxPackageInfo
) {
  const wrapperRoot = mount.querySelector<HTMLElement>(".pptx-preview-wrapper");
  if (!wrapperRoot) return;
  const rendered = Array.from(
    wrapperRoot.querySelectorAll<HTMLElement>(".pptx-preview-slide-wrapper")
  );
  if (rendered.length !== pkgInfo.slideSpecs.length || rendered.length <= 1) {
    return;
  }

  // pptx-preview orders slides by the numeric part of slideN.xml
  const numericOrder = [...pkgInfo.slideSpecs].sort((a, b) => {
    const na = Number.parseInt(
      /slide(\d+)\.xml$/i.exec(a.slidePath ?? "")?.[1] ?? String(a.slideIndex),
      10
    );
    const nb = Number.parseInt(
      /slide(\d+)\.xml$/i.exec(b.slidePath ?? "")?.[1] ?? String(b.slideIndex),
      10
    );
    return na - nb;
  });

  const isSameOrder = numericOrder.every(
    (s, i) => s.slideIndex === pkgInfo.slideSpecs[i].slideIndex
  );
  if (isSameOrder) return;

  const elBySlidePath = new Map<string, HTMLElement>();
  numericOrder.forEach((spec, domIdx) => {
    if (spec.slidePath && rendered[domIdx]) {
      elBySlidePath.set(spec.slidePath, rendered[domIdx]);
    }
  });

  for (const spec of pkgInfo.slideSpecs) {
    const el = spec.slidePath ? elBySlidePath.get(spec.slidePath) : null;
    if (el) wrapperRoot.appendChild(el);
  }
}

export async function renderPptxFallbackInShadow(
  mountEl: HTMLElement,
  buffer: ArrayBuffer,
  pkgInfo: ParsedPptxPackageInfo
): Promise<number> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(buffer);
  const { widthPx, heightPx, widthPt, heightPt } = pkgInfo.dimensions;
  const scale = widthPx / widthPt;

  const orderedPaths = pkgInfo.slideSpecs
    .map((s) => s.slidePath)
    .filter((p): p is string => Boolean(p && zip.files[p]));

  const slideNames =
    orderedPaths.length > 0
      ? orderedPaths
      : Object.keys(zip.files)
          .map((name) => {
            const m = /^ppt\/slides\/slide(\d+)\.xml$/i.exec(name);
            return m ? { name, num: Number.parseInt(m[1], 10) } : null;
          })
          .filter((v): v is { name: string; num: number } => v !== null)
          .sort((a, b) => a.num - b.num)
          .map((v) => v.name);

  if (slideNames.length === 0) return 0;

  mountEl.replaceChildren();
  const wrapper = document.createElement("div");
  wrapper.className = "pptx-preview-wrapper";
  wrapper.style.width = `${widthPx}px`;
  mountEl.appendChild(wrapper);

  const parser = new DOMParser();

  for (let idx = 0; idx < slideNames.length; idx++) {
    const name = slideNames[idx];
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

    const bgEl = document.createElement("div");
    bgEl.className = "slide-background";
    bgEl.style.position = "absolute";
    bgEl.style.left = "0";
    bgEl.style.top = "0";
    bgEl.style.width = "100%";
    bgEl.style.height = "100%";
    bgEl.style.zIndex = "0";
    if (spec?.background) {
      applyResolvedBackground(bgEl, pkgInfo.dimensions, spec.background);
    }
    slideCard.appendChild(bgEl);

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
    textLayer.style.position = "absolute";
    textLayer.style.left = "0";
    textLayer.style.top = "0";
    textLayer.style.zIndex = "4";
    textLayer.style.width = `${widthPt}px`;
    textLayer.style.height = `${heightPt}px`;
    textLayer.style.transformOrigin = "0 0";
    textLayer.style.transform = `scale(${scale})`;

    let flowOffsetTop = 36;
    const shapes = Array.from(doc.getElementsByTagName("p:sp"));
    for (const sp of shapes) {
      const ph = sp.getElementsByTagName("p:ph")[0];
      const phType = ph?.getAttribute("type") ?? "";
      const isTitle =
        phType === "title" || phType === "ctrTitle" || phType === "subTitle";

      const spPr = sp.getElementsByTagName("p:spPr")[0];
      const offEl = spPr?.getElementsByTagName("a:off")[0];
      const extEl = spPr?.getElementsByTagName("a:ext")[0];
      const xEmu = offEl ? Number.parseInt(offEl.getAttribute("x") ?? "0", 10) : NaN;
      const yEmu = offEl ? Number.parseInt(offEl.getAttribute("y") ?? "0", 10) : NaN;
      const cxEmu = extEl ? Number.parseInt(extEl.getAttribute("cx") ?? "0", 10) : 0;
      const cyEmu = extEl ? Number.parseInt(extEl.getAttribute("cy") ?? "0", 10) : 0;

      const hasBox = Number.isFinite(xEmu) && Number.isFinite(yEmu) && cxEmu > 0 && cyEmu > 0;
      const box = document.createElement("div");
      if (hasBox) {
        box.style.position = "absolute";
        box.style.left = `${xEmu / 12700}px`;
        box.style.top = `${yEmu / 12700}px`;
        box.style.width = `${cxEmu / 12700}px`;
        box.style.height = `${cyEmu / 12700}px`;
        box.style.padding = "4px 6px";
        box.style.boxSizing = "border-box";
      } else {
        box.style.position = "relative";
        box.style.padding = `${flowOffsetTop === 36 ? 36 : 6}px 48px 6px 48px`;
        flowOffsetTop += 32;
      }

      const paragraphs = Array.from(sp.getElementsByTagName("a:p"));
      let hasText = false;
      for (const p of paragraphs) {
        const runs = Array.from(p.getElementsByTagName("a:t"))
          .map((t) => t.textContent ?? "")
          .join("")
          .trim();
        if (!runs) continue;
        hasText = true;
        const el = document.createElement(isTitle ? "h2" : "p");
        el.textContent = runs;
        el.style.margin = "0 0 6px 0";
        el.style.fontSize = isTitle
          ? phType === "subTitle"
            ? "18px"
            : "26px"
          : "16px";
        el.style.fontWeight = isTitle ? "700" : "400";
        const pPr = p.getElementsByTagName("a:pPr")[0];
        const algn = pPr?.getAttribute("algn");
        el.style.textAlign =
          algn === "ctr"
            ? "center"
            : algn === "r"
              ? "right"
              : algn === "just"
                ? "justify"
                : isTitle
                  ? "center"
                  : "left";
        box.appendChild(el);
      }
      if (hasText) {
        textLayer.appendChild(box);
      }
    }

    if (textLayer.children.length === 0 && !spec?.slidePics.length) {
      const note = document.createElement("p");
      note.textContent = `Slide ${idx + 1}`;
      note.style.padding = "36px 48px";
      note.style.color = "#64748b";
      textLayer.appendChild(note);
    }

    slideCard.appendChild(textLayer);
    wrapper.appendChild(slideCard);
  }

  return slideNames.length;
}

export async function renderPptxDocument(params: {
  buffer: ArrayBuffer;
  createMount: (dims: SlideDimensions) => HTMLDivElement | null;
  setInstance: (inst: PptxPreviewInstance | null) => void;
  setSlideDims: (dims: SlideDimensions) => void;
  setTotalSlides: (count: number) => void;
  applyPagination: (index: number) => void;
  slideIndexToShow: number;
}): Promise<void> {
  let normalizedBuffer = params.buffer.slice(0);
  let pkgInfo: ParsedPptxPackageInfo;
  try {
    const prepared = await preparePptxPackageForPreview(normalizedBuffer);
    normalizedBuffer = prepared.normalizedBuffer;
    pkgInfo = prepared.pkgInfo;
  } catch {
    pkgInfo = await inspectPptxPackage(params.buffer.slice(0));
  }

  params.setSlideDims(pkgInfo.dimensions);

  const mount = params.createMount(pkgInfo.dimensions);
  if (!mount) return;

  const pptxMod = (await import("pptx-preview")) as unknown as {
    init: (
      el: HTMLElement,
      options: Record<string, unknown>
    ) => PptxPreviewInstance;
  };

  let previewer: PptxPreviewInstance | null = null;
  let slides: HTMLElement[] = [];

  try {
    previewer = pptxMod.init(mount, {
      width: pkgInfo.dimensions.widthPx,
      height: pkgInfo.dimensions.heightPx,
      mode: "list",
    });
    params.setInstance(previewer);
    await previewer.preview(normalizedBuffer.slice(0));
    slides = getSlideElements(mount);
  } catch (err) {
    console.warn("[TrustVault] pptx-preview fell back to local renderer:", err);
    slides = [];
  }

  const hasValidSlideBoxes =
    slides.length > 0 &&
    slides.some((s) => {
      const h = Number.parseFloat(s.style.height || "0");
      return Number.isFinite(h) && h > 10;
    });

  if (!hasValidSlideBoxes) {
    previewer?.destroy?.();
    params.setInstance(null);
    const fallbackCount = await renderPptxFallbackInShadow(
      mount,
      normalizedBuffer.slice(0),
      pkgInfo
    );
    if (fallbackCount === 0) {
      throw new Error("No slides found in presentation");
    }
    slides = getSlideElements(mount);
  } else {
    reorderRenderedSlidesBySldIdLst(mount, pkgInfo);
    slides = getSlideElements(mount);
  }

  slides.forEach((slideEl, idx) => {
    postProcessSlideDom(slideEl, pkgInfo.dimensions, pkgInfo.slideSpecs[idx]);
  });
  stripUnsafeNodesAndMapFonts(mount);

  params.setTotalSlides(slides.length);
  if (slides.length > 0) {
    params.applyPagination(
      Math.max(0, Math.min(params.slideIndexToShow, slides.length - 1))
    );
  }
}

export async function renderXlsxDocument(params: {
  buffer: ArrayBuffer;
  createMount: () => HTMLDivElement | null;
  setInstance: (inst: ExcelPreviewInstance | null) => void;
}): Promise<void> {
  await import("@js-preview/excel/lib/index.css");
  const mount = params.createMount();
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
  params.setInstance(previewer);
  await previewer.preview(params.buffer.slice(0));
  stripUnsafeNodesAndMapFonts(mount);
}
