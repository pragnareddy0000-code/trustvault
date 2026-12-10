export const EMU_PER_PX_96DPI = 9525;
export const EMU_PER_PT_72DPI = 12700;

export function emuToPx(emu: number): number {
  return Math.round(emu / EMU_PER_PX_96DPI);
}

export function emuToPt(emu: number): number {
  return emu / EMU_PER_PT_72DPI;
}

export interface SlideDimensions {
  widthPx: number;
  heightPx: number;
  widthPt: number;
  heightPt: number;
}

export interface XmlPicSpec {
  layer: "master" | "layout" | "slide";
  mediaTarget: string | null;
  xPt: number;
  yPt: number;
  wPt: number;
  hPt: number;
  rotateDeg: number;
  flipH: boolean;
  flipV: boolean;
  srcRect: {
    l: number;
    t: number;
    r: number;
    b: number;
  } | null;
}

export function parsePresentationSlideSize(
  presentationXml: string
): SlideDimensions {
  const match = /<p:sldSz\b([^>]*)\/?>/i.exec(presentationXml);
  if (match) {
    const attrs = match[1];
    const cxMatch = /\bcx="(\d+)"/i.exec(attrs);
    const cyMatch = /\bcy="(\d+)"/i.exec(attrs);
    const cx = cxMatch ? Number.parseInt(cxMatch[1], 10) : 0;
    const cy = cyMatch ? Number.parseInt(cyMatch[1], 10) : 0;
    if (cx > 0 && cy > 0) {
      return {
        widthPx: emuToPx(cx),
        heightPx: emuToPx(cy),
        widthPt: emuToPt(cx),
        heightPt: emuToPt(cy),
      };
    }
  }

  return {
    widthPx: 960,
    heightPx: 540,
    widthPt: 720,
    heightPt: 405,
  };
}

export function computeFitScale(
  containerWidth: number,
  slideWidthPx: number
): number {
  if (containerWidth <= 0 || slideWidthPx <= 0) return 1;
  return containerWidth / slideWidthPx;
}

const FONT_FALLBACK_MAP: Record<string, string> = {
  calibri: '"Carlito", "Calibri", "Liberation Sans", "Arimo", Arial, sans-serif',
  "calibri light":
    '"Carlito", "Calibri Light", "Calibri", "Liberation Sans", "Arimo", Arial, sans-serif',
  arial: '"Liberation Sans", "Arimo", Arial, Helvetica, sans-serif',
  "arial narrow": '"Liberation Sans Narrow", "Liberation Sans", "Arimo", Arial, sans-serif',
  cambria: '"Caladea", "Cambria", Georgia, "Times New Roman", serif',
  "times new roman": '"Tinos", "Liberation Serif", "Times New Roman", Georgia, serif',
  consolas: '"Cousine", "Liberation Mono", "Consolas", "Courier New", monospace',
  "courier new": '"Cousine", "Liberation Mono", "Courier New", monospace',
  segoe: '"Segoe UI", "Liberation Sans", "Arimo", Arial, sans-serif',
  "segoe ui": '"Segoe UI", "Liberation Sans", "Arimo", Arial, sans-serif',
  tahoma: '"Tahoma", "Liberation Sans", "Arimo", Arial, sans-serif',
  verdana: '"Verdana", "Liberation Sans", "Arimo", Arial, sans-serif',
};

export function mapOfficeFontFamily(fontName: string | null | undefined): string {
  if (!fontName) {
    return '"Carlito", "Calibri", "Liberation Sans", "Arimo", Arial, sans-serif';
  }
  const clean = fontName.replace(/['"]/g, "").trim();
  const mapped = FONT_FALLBACK_MAP[clean.toLowerCase()];
  if (mapped) return mapped;
  return `"${clean}", "Carlito", "Liberation Sans", "Arimo", Arial, sans-serif`;
}

function parseXmlAttrInt(tag: string, attr: string): number {
  const m = new RegExp(`\\b${attr}="(-?\\d+)"`, "i").exec(tag);
  return m ? Number.parseInt(m[1], 10) : 0;
}

function parseXmlRels(relsXml: string): Map<string, string> {
  const map = new Map<string, string>();
  const relMatches = relsXml.matchAll(/<Relationship\b([^>]*)\/?>/gi);
  for (const m of relMatches) {
    const attrs = m[1];
    const id = /\bId="([^"]+)"/i.exec(attrs)?.[1];
    const target = /\bTarget="([^"]+)"/i.exec(attrs)?.[1];
    if (id && target) {
      map.set(id, target.replace(/^\.\.\//, "ppt/").replace(/^\//, ""));
    }
  }
  return map;
}

export function extractPicSpecsFromXml(
  xml: string,
  rels: Map<string, string>,
  layer: "master" | "layout" | "slide"
): XmlPicSpec[] {
  const specs: XmlPicSpec[] = [];
  const picBlocks = xml.matchAll(/<p:pic\b[\s\S]*?<\/p:pic>/gi);

  for (const match of picBlocks) {
    const block = match[0];
    const offTag = /<a:off\b([^>]*)\/?>/i.exec(block)?.[1];
    const extTag = /<a:ext\b([^>]*)\/?>/i.exec(block)?.[1];
    if (!offTag || !extTag) continue;

    const x = parseXmlAttrInt(offTag, "x");
    const y = parseXmlAttrInt(offTag, "y");
    const cx = parseXmlAttrInt(extTag, "cx");
    const cy = parseXmlAttrInt(extTag, "cy");
    if (cx <= 0 || cy <= 0) continue;

    const xfrmTag = /<a:xfrm\b([^>]*)>/i.exec(block)?.[1] ?? "";
    const rotRaw = parseXmlAttrInt(xfrmTag, "rot");
    const flipH = /\bflipH="1"/i.test(xfrmTag);
    const flipV = /\bflipV="1"/i.test(xfrmTag);

    const srcRectTag = /<a:srcRect\b([^>]*)\/?>/i.exec(block)?.[1];
    const srcRect = srcRectTag
      ? {
          l: parseXmlAttrInt(srcRectTag, "l") / 100_000,
          t: parseXmlAttrInt(srcRectTag, "t") / 100_000,
          r: parseXmlAttrInt(srcRectTag, "r") / 100_000,
          b: parseXmlAttrInt(srcRectTag, "b") / 100_000,
        }
      : null;

    const embedId =
      /\br:embed="([^"]+)"/i.exec(block)?.[1] ??
      /\br:link="([^"]+)"/i.exec(block)?.[1] ??
      null;
    const mediaTarget = embedId ? (rels.get(embedId) ?? null) : null;

    specs.push({
      layer,
      mediaTarget,
      xPt: emuToPt(x),
      yPt: emuToPt(y),
      wPt: emuToPt(cx),
      hPt: emuToPt(cy),
      rotateDeg: rotRaw / 60_000,
      flipH,
      flipV,
      srcRect,
    });
  }

  return specs;
}

export interface ParsedPptxPackageInfo {
  dimensions: SlideDimensions;
  slideCount: number;
  slideSpecs: Array<{
    slideIndex: number;
    masterPics: XmlPicSpec[];
    layoutPics: XmlPicSpec[];
    slidePics: XmlPicSpec[];
    mediaDataUris: Map<string, string>;
  }>;
}

function guessMediaMime(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "gif") return "image/gif";
  if (ext === "webp") return "image/webp";
  if (ext === "svg") return "image/svg+xml";
  return "application/octet-stream";
}

export async function inspectPptxPackage(
  buffer: ArrayBuffer
): Promise<ParsedPptxPackageInfo> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(buffer);

  const presXml = zip.files["ppt/presentation.xml"]
    ? await zip.files["ppt/presentation.xml"].async("text")
    : "";
  const dimensions = parsePresentationSlideSize(presXml);

  const mediaDataUris = new Map<string, string>();
  for (const fileName of Object.keys(zip.files)) {
    if (fileName.startsWith("ppt/media/")) {
      const mime = guessMediaMime(fileName);
      if (mime.startsWith("image/") && mime !== "image/svg+xml") {
        const b64 = await zip.files[fileName].async("base64");
        mediaDataUris.set(fileName, `data:${mime};base64,${b64}`);
      }
    }
  }

  const slidePaths = Object.keys(zip.files)
    .map((name) => {
      const m = /^ppt\/slides\/slide(\d+)\.xml$/i.exec(name);
      return m ? { name, num: Number.parseInt(m[1], 10) } : null;
    })
    .filter((v): v is { name: string; num: number } => v !== null)
    .sort((a, b) => a.num - b.num);

  const slideSpecs: ParsedPptxPackageInfo["slideSpecs"] = [];

  for (let idx = 0; idx < slidePaths.length; idx++) {
    const slidePath = slidePaths[idx].name;
    const slideXml = await zip.files[slidePath].async("text");
    const slideRelsPath =
      slidePath.replace("ppt/slides/slide", "ppt/slides/_rels/slide") +
      ".rels";
    const slideRelsXml = zip.files[slideRelsPath]
      ? await zip.files[slideRelsPath].async("text")
      : "";
    const slideRels = parseXmlRels(slideRelsXml);
    const slidePics = extractPicSpecsFromXml(slideXml, slideRels, "slide");

    let layoutPath: string | null = null;
    for (const target of slideRels.values()) {
      if (target.includes("slideLayouts/")) {
        layoutPath = target;
        break;
      }
    }

    let layoutPics: XmlPicSpec[] = [];
    let masterPics: XmlPicSpec[] = [];

    if (layoutPath && zip.files[layoutPath]) {
      const layoutXml = await zip.files[layoutPath].async("text");
      const layoutRelsPath =
        layoutPath.replace(
          "ppt/slideLayouts/slideLayout",
          "ppt/slideLayouts/_rels/slideLayout"
        ) + ".rels";
      const layoutRelsXml = zip.files[layoutRelsPath]
        ? await zip.files[layoutRelsPath].async("text")
        : "";
      const layoutRels = parseXmlRels(layoutRelsXml);
      layoutPics = extractPicSpecsFromXml(layoutXml, layoutRels, "layout");

      let masterPath: string | null = null;
      for (const target of layoutRels.values()) {
        if (target.includes("slideMasters/")) {
          masterPath = target;
          break;
        }
      }

      if (masterPath && zip.files[masterPath]) {
        const masterXml = await zip.files[masterPath].async("text");
        const masterRelsPath =
          masterPath.replace(
            "ppt/slideMasters/slideMaster",
            "ppt/slideMasters/_rels/slideMaster"
          ) + ".rels";
        const masterRelsXml = zip.files[masterRelsPath]
          ? await zip.files[masterRelsPath].async("text")
          : "";
        const masterRels = parseXmlRels(masterRelsXml);
        masterPics = extractPicSpecsFromXml(masterXml, masterRels, "master");
      }
    }

    slideSpecs.push({
      slideIndex: idx,
      masterPics,
      layoutPics,
      slidePics,
      mediaDataUris,
    });
  }

  return {
    dimensions,
    slideCount: slidePaths.length,
    slideSpecs,
  };
}
