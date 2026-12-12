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

export type ResolvedSlideBackground =
  | { type: "none" }
  | { type: "solid"; color: string }
  | { type: "gradient"; css: string }
  | {
      type: "image";
      dataUri: string;
      alpha?: number;
      fillRect?: { l: number; t: number; r: number; b: number };
    };

export interface ParsedPptxPackageInfo {
  dimensions: SlideDimensions;
  slideCount: number;
  slideSpecs: Array<{
    slideIndex: number;
    slidePath?: string;
    background?: ResolvedSlideBackground;
    masterPics: XmlPicSpec[];
    layoutPics: XmlPicSpec[];
    slidePics: XmlPicSpec[];
    mediaDataUris: Map<string, string>;
  }>;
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
  "arial narrow":
    '"Liberation Sans Narrow", "Liberation Sans", "Arimo", Arial, sans-serif',
  cambria: '"Caladea", "Cambria", Georgia, "Times New Roman", serif',
  "times new roman":
    '"Tinos", "Liberation Serif", "Times New Roman", Georgia, serif',
  consolas: '"Cousine", "Liberation Mono", "Consolas", "Courier New", monospace',
  "courier new": '"Cousine", "Liberation Mono", "Courier New", monospace',
  segoe: '"Segoe UI", "Liberation Sans", "Arimo", Arial, sans-serif',
  "segoe ui": '"Segoe UI", "Liberation Sans", "Arimo", Arial, sans-serif',
  tahoma: '"Tahoma", "Liberation Sans", "Arimo", Arial, sans-serif',
  verdana: '"Verdana", "Liberation Sans", "Arimo", Arial, sans-serif',
};

export function mapOfficeFontFamily(
  fontName: string | null | undefined
): string {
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

function getRelsPath(partPath: string): string {
  const idx = partPath.lastIndexOf("/");
  if (idx === -1) return `_rels/${partPath}.rels`;
  const dir = partPath.slice(0, idx);
  const file = partPath.slice(idx + 1);
  return `${dir}/_rels/${file}.rels`;
}

function resolveOpcTarget(basePartPath: string, rawTarget: string): string {
  const cleaned = rawTarget.replace(/\\/g, "/").trim();
  if (!cleaned) return "";
  if (
    cleaned.startsWith("http://") ||
    cleaned.startsWith("https://") ||
    cleaned.startsWith("mailto:")
  ) {
    return cleaned;
  }
  if (cleaned.startsWith("/")) {
    return cleaned.slice(1);
  }
  const baseDir = basePartPath.includes("/")
    ? basePartPath.slice(0, basePartPath.lastIndexOf("/"))
    : "";
  const segments = (baseDir ? `${baseDir}/${cleaned}` : cleaned).split("/");
  const stack: string[] = [];
  for (const seg of segments) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      stack.pop();
    } else {
      stack.push(seg);
    }
  }
  return stack.join("/");
}

interface ParsedRelEntry {
  id: string;
  type: string;
  target: string;
  rawTarget: string;
  targetMode?: string;
}

function parseXmlRelsEntries(
  relsXml: string,
  basePartPath: string
): ParsedRelEntry[] {
  const entries: ParsedRelEntry[] = [];
  const relMatches = relsXml.matchAll(/<Relationship\b([^>]*)\/?>/gi);
  for (const m of relMatches) {
    const attrs = m[1];
    const id = /\bId="([^"]+)"/i.exec(attrs)?.[1];
    const rawTarget = /\bTarget="([^"]+)"/i.exec(attrs)?.[1];
    const type = /\bType="([^"]+)"/i.exec(attrs)?.[1] ?? "";
    const targetMode = /\bTargetMode="([^"]+)"/i.exec(attrs)?.[1];
    if (id && rawTarget) {
      entries.push({
        id,
        type,
        rawTarget,
        target:
          targetMode?.toLowerCase() === "external"
            ? rawTarget
            : resolveOpcTarget(basePartPath, rawTarget),
        targetMode,
      });
    }
  }
  return entries;
}

function parseXmlRels(
  relsXml: string,
  basePartPath = "ppt/slides/slide1.xml"
): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of parseXmlRelsEntries(relsXml, basePartPath)) {
    map.set(entry.id, entry.target);
  }
  return map;
}

function stripGroupBlocks(xml: string): string {
  let result = "";
  let pos = 0;
  while (pos < xml.length) {
    const openIdx = xml.indexOf("<p:grpSp", pos);
    if (openIdx === -1) {
      result += xml.slice(pos);
      break;
    }
    const nextChar = xml[openIdx + "<p:grpSp".length];
    if (nextChar !== ">" && nextChar !== " " && nextChar !== "\t" && nextChar !== "\r" && nextChar !== "\n" && nextChar !== "/") {
      result += xml.slice(pos, openIdx + 8);
      pos = openIdx + 8;
      continue;
    }
    result += xml.slice(pos, openIdx);
    let depth = 1;
    let cursor = openIdx + 8;
    while (cursor < xml.length && depth > 0) {
      const nextOpen = xml.indexOf("<p:grpSp", cursor);
      const nextClose = xml.indexOf("</p:grpSp>", cursor);
      if (nextClose === -1) {
        cursor = xml.length;
        break;
      }
      if (nextOpen !== -1 && nextOpen < nextClose) {
        const ch = xml[nextOpen + "<p:grpSp".length];
        if (ch === ">" || ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
          depth++;
        }
        cursor = nextOpen + 8;
      } else {
        depth--;
        cursor = nextClose + "</p:grpSp>".length;
      }
    }
    pos = cursor;
  }
  return result;
}

export function extractPicSpecsFromXml(
  xml: string,
  rels: Map<string, string>,
  layer: "master" | "layout" | "slide",
  options?: { excludeGroups?: boolean }
): XmlPicSpec[] {
  const sourceXml = options?.excludeGroups ? stripGroupBlocks(xml) : xml;
  const specs: XmlPicSpec[] = [];
  const picBlocks = sourceXml.matchAll(/<p:pic\b[\s\S]*?<\/p:pic>/gi);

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

function guessMediaMime(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "gif") return "image/gif";
  if (ext === "webp") return "image/webp";
  if (ext === "svg") return "image/svg+xml";
  return "application/octet-stream";
}

function parseThemeColors(themeXml: string): Record<string, string> {
  const colors: Record<string, string> = {};
  const schemeMatch = /<a:clrScheme\b[^>]*>([\s\S]*?)<\/a:clrScheme>/i.exec(
    themeXml
  );
  if (!schemeMatch) return colors;
  const schemeBody = schemeMatch[1];
  const entryRegex = /<a:([a-z0-9]+)\b[^>]*>([\s\S]*?)<\/a:\1>/gi;
  for (const m of schemeBody.matchAll(entryRegex)) {
    const name = m[1];
    const inner = m[2];
    const srgb = /<a:srgbClr\b[^>]*\bval="([0-9a-f]{6})"/i.exec(inner)?.[1];
    const sys = /<a:sysClr\b[^>]*\blastClr="([0-9a-f]{6})"/i.exec(inner)?.[1];
    const hex = srgb || sys;
    if (hex) colors[name] = `#${hex}`;
  }
  return colors;
}

function parseThemeFonts(themeXml: string): {
  majorLatin: string | null;
  minorLatin: string | null;
} {
  const majorBlock =
    /<a:majorFont\b[^>]*>([\s\S]*?)<\/a:majorFont>/i.exec(themeXml)?.[1] ?? "";
  const minorBlock =
    /<a:minorFont\b[^>]*>([\s\S]*?)<\/a:minorFont>/i.exec(themeXml)?.[1] ?? "";
  const majorLatin =
    /<a:latin\b[^>]*\btypeface="([^"]+)"/i.exec(majorBlock)?.[1] ?? null;
  const minorLatin =
    /<a:latin\b[^>]*\btypeface="([^"]+)"/i.exec(minorBlock)?.[1] ?? null;
  return { majorLatin, minorLatin };
}

function parseColorMap(masterXml: string): Record<string, string> {
  const map: Record<string, string> = {};
  const tag = /<p:clrMap\b([^>]*)\/?>/i.exec(masterXml)?.[1];
  if (!tag) return map;
  for (const m of tag.matchAll(/\b([a-z0-9]+)="([^"]+)"/gi)) {
    map[m[1]] = m[2];
  }
  return map;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    Number.parseInt(clean.slice(0, 2), 16) || 0,
    Number.parseInt(clean.slice(2, 4), 16) || 0,
    Number.parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function resolveColorFromXml(
  colorContainerXml: string,
  themeColors: Record<string, string>,
  colorMap: Record<string, string>
): string | null {
  let baseHex: string | null = null;
  let inner = "";

  const srgbMatch = /<a:srgbClr\b[^>]*\bval="([0-9a-f]{6})"([^>]*)(?:\/>|>([\s\S]*?)<\/a:srgbClr>)/i.exec(
    colorContainerXml
  );
  if (srgbMatch) {
    baseHex = `#${srgbMatch[1]}`;
    inner = srgbMatch[3] ?? "";
  } else {
    const schemeMatch = /<a:schemeClr\b[^>]*\bval="([^"]+)"([^>]*)(?:\/>|>([\s\S]*?)<\/a:schemeClr>)/i.exec(
      colorContainerXml
    );
    if (schemeMatch) {
      const rawKey = schemeMatch[1];
      const mappedKey = colorMap[rawKey] ?? rawKey;
      baseHex = themeColors[mappedKey] ?? themeColors[rawKey] ?? null;
      inner = schemeMatch[3] ?? "";
    } else {
      const sysMatch = /<a:sysClr\b[^>]*\blastClr="([0-9a-f]{6})"([^>]*)(?:\/>|>([\s\S]*?)<\/a:sysClr>)/i.exec(
        colorContainerXml
      );
      if (sysMatch) {
        baseHex = `#${sysMatch[1]}`;
        inner = sysMatch[3] ?? "";
      }
    }
  }

  if (!baseHex) return null;

  let [r, g, b] = hexToRgb(baseHex);
  const lumMod = /<a:lumMod\b[^>]*\bval="(\d+)"/i.exec(inner)?.[1];
  const lumOff = /<a:lumOff\b[^>]*\bval="(-?\d+)"/i.exec(inner)?.[1];
  const tint = /<a:tint\b[^>]*\bval="(\d+)"/i.exec(inner)?.[1];
  const shade = /<a:shade\b[^>]*\bval="(\d+)"/i.exec(inner)?.[1];
  const alphaVal = /<a:alpha\b[^>]*\bval="(\d+)"/i.exec(inner)?.[1];

  if (lumMod || lumOff) {
    const [h, s, l0] = rgbToHsl(r, g, b);
    let l = l0;
    if (lumMod) l = Math.min(1, l * (Number.parseInt(lumMod, 10) / 100_000));
    if (lumOff)
      l = Math.max(0, Math.min(1, l + Number.parseInt(lumOff, 10) / 100_000));
    [r, g, b] = hslToRgb(h, s, l);
  }
  if (tint) {
    const factor = Math.min(1, Number.parseInt(tint, 10) / 100_000);
    const [h, s, l] = rgbToHsl(r, g, b);
    [r, g, b] = hslToRgb(h, s, l * factor + (1 - factor));
  }
  if (shade) {
    const factor = Math.min(1, Number.parseInt(shade, 10) / 100_000);
    r = Math.round(r * factor);
    g = Math.round(g * factor);
    b = Math.round(b * factor);
  }

  const alpha = alphaVal ? Number.parseInt(alphaVal, 10) / 100_000 : 1;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function parseSingleBgXml(
  xml: string,
  rels: Map<string, string>,
  mediaDataUris: Map<string, string>,
  themeColors: Record<string, string>,
  colorMap: Record<string, string>
): ResolvedSlideBackground {
  const bgMatch = /<p:bg\b[^>]*>([\s\S]*?)<\/p:bg>/i.exec(xml);
  if (!bgMatch) return { type: "none" };
  const bgInner = bgMatch[1];

  const bgPrMatch = /<p:bgPr\b[^>]*>([\s\S]*?)<\/p:bgPr>/i.exec(bgInner);
  if (bgPrMatch) {
    const pr = bgPrMatch[1];

    const blipMatch = /<a:blipFill\b[^>]*>([\s\S]*?)<\/a:blipFill>/i.exec(pr);
    if (blipMatch) {
      const blipInner = blipMatch[1];
      const embedId = /\br:embed="([^"]+)"/i.exec(blipInner)?.[1];
      const target = embedId ? rels.get(embedId) : undefined;
      const dataUri = target ? mediaDataUris.get(target) : undefined;
      if (dataUri) {
        const amt = /<a:alphaModFix\b[^>]*\bamt="(\d+)"/i.exec(blipInner)?.[1];
        const fillRectTag = /<a:fillRect\b([^>]*)\/?>/i.exec(blipInner)?.[1];
        return {
          type: "image",
          dataUri,
          alpha: amt ? Number.parseInt(amt, 10) / 100_000 : undefined,
          fillRect: fillRectTag
            ? {
                l: parseXmlAttrInt(fillRectTag, "l") / 100_000,
                t: parseXmlAttrInt(fillRectTag, "t") / 100_000,
                r: parseXmlAttrInt(fillRectTag, "r") / 100_000,
                b: parseXmlAttrInt(fillRectTag, "b") / 100_000,
              }
            : undefined,
        };
      }
    }

    const gradMatch = /<a:gradFill\b[^>]*>([\s\S]*?)<\/a:gradFill>/i.exec(pr);
    if (gradMatch) {
      const gradInner = gradMatch[1];
      const stops: Array<{ pos: number; color: string }> = [];
      for (const gs of gradInner.matchAll(
        /<a:gs\b[^>]*\bpos="(\d+)"[^>]*>([\s\S]*?)<\/a:gs>/gi
      )) {
        const pos = Number.parseInt(gs[1], 10) / 1000;
        const color = resolveColorFromXml(gs[2], themeColors, colorMap);
        if (color) stops.push({ pos, color });
      }
      if (stops.length > 0) {
        stops.sort((a, b) => a.pos - b.pos);
        const stopCss = stops.map((s) => `${s.color} ${s.pos}%`).join(", ");
        const pathType = /<a:path\b[^>]*\bpath="([^"]+)"/i.exec(gradInner)?.[1];
        if (pathType === "circle") {
          return {
            type: "gradient",
            css: `radial-gradient(circle at center, ${stopCss})`,
          };
        }
        const angRaw = /<a:lin\b[^>]*\bang="(\d+)"/i.exec(gradInner)?.[1];
        const angDeg = angRaw
          ? Math.round(Number.parseInt(angRaw, 10) / 60_000) + 90
          : 90;
        return {
          type: "gradient",
          css: `linear-gradient(${angDeg}deg, ${stopCss})`,
        };
      }
    }

    const solidMatch = /<a:solidFill\b[^>]*>([\s\S]*?)<\/a:solidFill>/i.exec(
      pr
    );
    if (solidMatch) {
      const color = resolveColorFromXml(solidMatch[1], themeColors, colorMap);
      if (color) return { type: "solid", color };
    }
  }

  const bgRefMatch = /<p:bgRef\b[^>]*>([\s\S]*?)<\/p:bgRef>/i.exec(bgInner);
  if (bgRefMatch) {
    const color = resolveColorFromXml(bgRefMatch[1], themeColors, colorMap);
    if (color) return { type: "solid", color };
  }

  return { type: "none" };
}

function getOrderedSlidePaths(
  zipFiles: Record<string, unknown>,
  presXml: string,
  presRelsXml: string
): string[] {
  const allSlideFiles = Object.keys(zipFiles)
    .map((name) => {
      const m = /^ppt\/slides\/slide(\d+)\.xml$/i.exec(name);
      return m ? { name, num: Number.parseInt(m[1], 10) } : null;
    })
    .filter((v): v is { name: string; num: number } => v !== null)
    .sort((a, b) => a.num - b.num)
    .map((v) => v.name);

  if (!presXml || !presRelsXml) return allSlideFiles;

  const presRels = parseXmlRels(presRelsXml, "ppt/presentation.xml");
  const sldIdLstMatch = /<p:sldIdLst\b[^>]*>([\s\S]*?)<\/p:sldIdLst>/i.exec(
    presXml
  );
  if (!sldIdLstMatch) return allSlideFiles;

  const ordered: string[] = [];
  const seen = new Set<string>();
  for (const m of sldIdLstMatch[1].matchAll(/<p:sldId\b([^>]*)\/?>/gi)) {
    const rId = /\br:id="([^"]+)"/i.exec(m[1])?.[1];
    if (!rId) continue;
    const target = presRels.get(rId);
    if (target && zipFiles[target] && !seen.has(target)) {
      seen.add(target);
      ordered.push(target);
    }
  }

  for (const name of allSlideFiles) {
    if (!seen.has(name)) ordered.push(name);
  }
  return ordered;
}

function unwrapAlternateContent(xml: string): string {
  let out = xml;
  for (let pass = 0; pass < 6; pass++) {
    const start = out.lastIndexOf("<mc:AlternateContent");
    if (start === -1) break;
    const end = out.indexOf("</mc:AlternateContent>", start);
    if (end === -1) break;

    const fullEnd = end + "</mc:AlternateContent>".length;
    const block = out.slice(start, fullEnd);
    const fallbackMatch = /<mc:Fallback\b[^>]*>([\s\S]*?)<\/mc:Fallback>/i.exec(
      block
    );
    const choiceMatch = /<mc:Choice\b[^>]*>([\s\S]*?)<\/mc:Choice>/i.exec(
      block
    );
    const replacement = fallbackMatch
      ? fallbackMatch[1]
      : choiceMatch
        ? choiceMatch[1]
        : "";
    out = out.slice(0, start) + replacement + out.slice(fullEnd);
  }
  return out;
}

function shiftFirstXfrmOffX(elementXml: string, deltaEmu: number): string {
  const xfrmStart = elementXml.indexOf("<a:xfrm");
  if (xfrmStart === -1) return elementXml;
  const xfrmClose = elementXml.indexOf("</a:xfrm>", xfrmStart);
  if (xfrmClose === -1) return elementXml;
  const xfrmSlice = elementXml.slice(xfrmStart, xfrmClose);
  const updatedSlice = xfrmSlice.replace(
    /<a:off\b([^>]*)\/?>/i,
    (full, attrs: string) => {
      const xMatch = /\bx="(-?\d+)"/i.exec(attrs);
      const nextX = (xMatch ? Number.parseInt(xMatch[1], 10) : 0) + deltaEmu;
      if (xMatch) {
        return full.replace(/\bx="-?\d+"/i, `x="${nextX}"`);
      }
      return full.replace("<a:off", `<a:off x="${nextX}"`);
    }
  );
  return (
    elementXml.slice(0, xfrmStart) + updatedSlice + elementXml.slice(xfrmClose)
  );
}

function findMatchingTagEnd(
  xml: string,
  startIdx: number,
  tagName: string
): number {
  const openToken = `<${tagName}`;
  const closeToken = `</${tagName}>`;
  let depth = 0;
  let cursor = startIdx;
  while (cursor < xml.length) {
    const nextOpen = xml.indexOf(openToken, cursor);
    const nextClose = xml.indexOf(closeToken, cursor);
    if (nextClose === -1) return -1;
    if (nextOpen !== -1 && nextOpen < nextClose) {
      const ch = xml[nextOpen + openToken.length];
      if (ch === ">" || ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
        depth++;
      }
      cursor = nextOpen + openToken.length;
    } else {
      depth--;
      cursor = nextClose + closeToken.length;
      if (depth === 0) return cursor;
    }
  }
  return -1;
}

function normalizeGroupChildrenInRange(
  groupInnerXml: string,
  deltaEmu: number
): string {
  const childTags = [
    "p:sp",
    "p:pic",
    "p:cxnSp",
    "p:graphicFrame",
    "p:grpSp",
  ];
  let result = "";
  let pos = 0;

  while (pos < groupInnerXml.length) {
    let earliestIdx = -1;
    let earliestTag = "";
    for (const tag of childTags) {
      const idx = groupInnerXml.indexOf(`<${tag}`, pos);
      if (idx !== -1) {
        const ch = groupInnerXml[idx + tag.length + 1];
        if (ch === ">" || ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
          if (earliestIdx === -1 || idx < earliestIdx) {
            earliestIdx = idx;
            earliestTag = tag;
          }
        }
      }
    }

    if (earliestIdx === -1) {
      result += groupInnerXml.slice(pos);
      break;
    }

    result += groupInnerXml.slice(pos, earliestIdx);
    const endIdx = findMatchingTagEnd(groupInnerXml, earliestIdx, earliestTag);
    if (endIdx === -1) {
      result += groupInnerXml.slice(earliestIdx);
      break;
    }

    let childXml = groupInnerXml.slice(earliestIdx, endIdx);
    if (earliestTag === "p:grpSp") {
      // Shift nested group's own <a:off x> (inside its <p:grpSpPr>) in parent coords,
      // AND recursively normalize the nested group's own chOff + children.
      childXml = normalizeSingleGroupBlock(childXml);
      childXml = shiftFirstXfrmOffX(childXml, deltaEmu);
    } else {
      childXml = shiftFirstXfrmOffX(childXml, deltaEmu);
    }
    result += childXml;
    pos = endIdx;
  }

  return result;
}

function normalizeSingleGroupBlock(grpXml: string): string {
  const grpSpPrStart = grpXml.indexOf("<p:grpSpPr");
  const grpSpPrEnd = grpXml.indexOf("</p:grpSpPr>");
  if (grpSpPrStart === -1 || grpSpPrEnd === -1) return grpXml;

  const grpSpPrBlock = grpXml.slice(grpSpPrStart, grpSpPrEnd + "</p:grpSpPr>".length);
  const chExtTag = /<a:chExt\b([^>]*)\/?>/i.exec(grpSpPrBlock)?.[1] ?? "";
  const chCx = parseXmlAttrInt(chExtTag, "cx");
  const extTag = /<a:ext\b([^>]*)\/?>/i.exec(grpSpPrBlock)?.[1] ?? "";
  const extCx = parseXmlAttrInt(extTag, "cx");

  // Only apply EMU shift if group dimensions are genuinely EMU (> 20000)
  if (chCx <= 20_000 && extCx <= 20_000) {
    return grpXml;
  }

  const DELTA_EMU = 1_000_000;
  const updatedGrpSpPr = grpSpPrBlock.replace(
    /<a:chOff\b([^>]*)\/?>/i,
    (full, attrs: string) => {
      const xMatch = /\bx="(-?\d+)"/i.exec(attrs);
      const nextX = (xMatch ? Number.parseInt(xMatch[1], 10) : 0) + DELTA_EMU;
      if (xMatch) {
        return full.replace(/\bx="-?\d+"/i, `x="${nextX}"`);
      }
      return full.replace("<a:chOff", `<a:chOff x="${nextX}"`);
    }
  );

  const afterPrStart = grpSpPrEnd + "</p:grpSpPr>".length;
  const closeGrpIdx = grpXml.lastIndexOf("</p:grpSp>");
  if (closeGrpIdx <= afterPrStart) return grpXml;

  const innerChildren = grpXml.slice(afterPrStart, closeGrpIdx);
  const updatedChildren = normalizeGroupChildrenInRange(
    innerChildren,
    DELTA_EMU
  );

  return (
    grpXml.slice(0, grpSpPrStart) +
    updatedGrpSpPr +
    updatedChildren +
    grpXml.slice(closeGrpIdx)
  );
}

function normalizeGroupsInXml(xml: string, isWps: boolean): string {
  if (isWps) return xml;
  let result = "";
  let pos = 0;
  while (pos < xml.length) {
    const openIdx = xml.indexOf("<p:grpSp", pos);
    if (openIdx === -1) {
      result += xml.slice(pos);
      break;
    }
    const ch = xml[openIdx + "<p:grpSp".length];
    if (ch !== ">" && ch !== " " && ch !== "\t" && ch !== "\r" && ch !== "\n") {
      result += xml.slice(pos, openIdx + 8);
      pos = openIdx + 8;
      continue;
    }
    result += xml.slice(pos, openIdx);
    const endIdx = findMatchingTagEnd(xml, openIdx, "p:grpSp");
    if (endIdx === -1) {
      result += xml.slice(openIdx);
      break;
    }
    result += normalizeSingleGroupBlock(xml.slice(openIdx, endIdx));
    pos = endIdx;
  }
  return result;
}

function normalizeSlideOrTemplateXml(
  rawXml: string,
  options: {
    layer: "master" | "layout" | "slide";
    isWps: boolean;
    majorLatin: string | null;
    minorLatin: string | null;
    validEmbedIds: Set<string>;
    layoutPlaceholders?: Set<string>;
    masterXfrmByPh?: Map<string, string>;
  }
): string {
  let xml = unwrapAlternateContent(rawXml);

  // Strip <p:pic> blocks that only reference external r:link without r:embed
  // or whose embed rId does not exist in rels, preventing crashes in pptx-preview.
  xml = xml.replace(/<p:pic(?:\s[^>]*)?>[\s\S]*?<\/p:pic>/gi, (picBlock) => {
    const embedId = /\br:embed="([^"]+)"/i.exec(picBlock)?.[1];
    if (!embedId || !options.validEmbedIds.has(embedId)) {
      return "";
    }
    return picBlock;
  });

  // In slideMaster and slideLayout, ensure non-placeholder shapes have userDrawn="1"
  // so pptx-preview does not discard decorative background shapes/header bars.
  if (options.layer === "master" || options.layer === "layout") {
    xml = xml.replace(/<p:sp(?:\s[^>]*)?>[\s\S]*?<\/p:sp>/gi, (spBlock) => {
      if (/<p:ph\b/i.test(spBlock)) return spBlock;
      if (/<p:nvPr\b[^>]*\buserDrawn="1"/i.test(spBlock)) return spBlock;
      return spBlock.replace(
        /<p:nvPr\b((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/i,
        (m, attrs: string, selfClose: string) => {
          if (/\buserDrawn="/i.test(attrs)) {
            return m.replace(/\buserDrawn="[^"]*"/i, 'userDrawn="1"');
          }
          return `<p:nvPr${attrs} userDrawn="1"${selfClose}>`;
        }
      );
    });
  }

  // On slides, if a placeholder <p:sp> lacks <a:xfrm> and its slideLayout does not
  // define that placeholder, inject <a:xfrm> from slideMaster (or safe fallback) so
  // pptx-preview does not throw in getNodeInheritAttrsByType/ByIdx.
  if (options.layer === "slide" && options.layoutPlaceholders) {
    xml = xml.replace(/<p:sp(?:\s[^>]*)?>[\s\S]*?<\/p:sp>/gi, (spBlock) => {
      const phMatch = /<p:ph\b([^>]*)\/?>/i.exec(spBlock);
      if (!phMatch) return spBlock;
      if (/<a:xfrm\b/i.test(spBlock)) return spBlock;

      const phAttrs = phMatch[1];
      const phType = /\btype="([^"]+)"/i.exec(phAttrs)?.[1];
      const phIdx = /\bidx="([^"]+)"/i.exec(phAttrs)?.[1];
      const hasInLayout =
        (phType && options.layoutPlaceholders!.has(`type:${phType}`)) ||
        (phIdx && options.layoutPlaceholders!.has(`idx:${phIdx}`));
      if (hasInLayout) return spBlock;

      const xfrm =
        (phType && options.masterXfrmByPh?.get(`type:${phType}`)) ||
        (phIdx && options.masterXfrmByPh?.get(`idx:${phIdx}`)) ||
        '<a:xfrm><a:off x="457200" y="274320"/><a:ext cx="8229600" cy="1143000"/></a:xfrm>';

      if (/<p:spPr\s*\/>/i.test(spBlock)) {
        return spBlock.replace(/<p:spPr\s*\/>/i, `<p:spPr>${xfrm}</p:spPr>`);
      }
      if (/<\/p:spPr>/i.test(spBlock)) {
        return spBlock.replace(/<\/p:spPr>/i, `${xfrm}</p:spPr>`);
      }
      return spBlock;
    });
  }

  // Strip <a:fillRef idx="0"> (no fill) so pptx-preview does not paint transparent shapes solid.
  xml = xml.replace(
    /<a:fillRef\b[^>]*\bidx="0"(?:[^>"']|"[^"]*"|'[^']*')*(?:\/>|>[\s\S]*?<\/a:fillRef>)/gi,
    ""
  );

  // Duplicate single <a:gs> stop in <a:gsLst> so pptx-preview's n.map(...) never crashes.
  xml = xml.replace(
    /<a:gsLst\b[^>]*>([\s\S]*?)<\/a:gsLst>/gi,
    (full, inner: string) => {
      const stops = inner.match(/<a:gs\b[\s\S]*?<\/a:gs>/gi);
      if (stops && stops.length === 1) {
        return `<a:gsLst>${stops[0]}${stops[0]}</a:gsLst>`;
      }
      return full;
    }
  );

  // Convert <a:fld ...>...</a:fld> (slide numbers, dates) to <a:r>...</a:r> so text renders.
  xml = xml.replace(
    /<a:fld\b(?:[^>"']|"[^"]*"|'[^']*')*>([\s\S]*?)<\/a:fld>/gi,
    "<a:r>$1</a:r>"
  );

  // Ensure shapes with fill/border or non-zero p:style/fillRef have a geometry so pptx-preview renders them.
  // Also default txBox="1" paragraphs without algn to algn="l" (PowerPoint default) instead of pptx-preview's "center".
  xml = xml.replace(/<p:sp(?:\s[^>]*)?>[\s\S]*?<\/p:sp>/gi, (spBlock) => {
    let next = spBlock;
    if (!/<a:prstGeom\b|<a:custGeom\b/i.test(next)) {
      const hasVisualStyle =
        /<a:(solidFill|gradFill|blipFill|ln)\b/i.test(next) ||
        /<a:fillRef\b[^>]*\bidx="[1-9]/i.test(next);
      if (hasVisualStyle) {
        next = next.replace(
          /<\/p:spPr>/i,
          '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>'
        );
      }
    }

    const isTextBox = /\btxBox="1"/i.test(next);
    const hasLstAlign = /<a:lstStyle\b[\s\S]*?\balgn="/i.test(next);
    if (isTextBox && !hasLstAlign) {
      next = next.replace(/<a:p(?:\s[^>]*)?>([\s\S]*?)<\/a:p>/gi, (pFull, pInner: string) => {
        if (/<a:pPr\b/i.test(pInner)) {
          return pFull.replace(
            /<a:pPr\b((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/i,
            (m, attrs: string, sc: string) => {
              if (/\balgn="/i.test(attrs)) return m;
              return `<a:pPr${attrs} algn="l"${sc}>`;
            }
          );
        }
        return pFull.replace(/<a:p([^>]*)>/i, `<a:p$1><a:pPr algn="l"/>`);
      });
    }

    return next;
  });

  // Propagate <a:latin typeface="..."> (and theme font tokens +mj-lt / +mn-lt)
  // into <a:ea> when <a:ea> is missing, because pptx-preview reads <a:ea>.
  // Carefully avoid matching self-closing <a:rPr .../> across multiple runs.
  xml = xml.replace(
    /<(a:rPr|a:defRPr)\b((?:[^>"']|"[^"]*"|'[^']*')*?)(?:\/>|>([\s\S]*?)<\/\1>)/gi,
    (full, tag: string, attrs: string, inner: string | undefined) => {
      if (inner === undefined || /<a:ea\b/i.test(inner)) return full;
      const latinMatch = /<a:latin\b[^>]*\btypeface="([^"]+)"/i.exec(inner);
      let typeface = latinMatch?.[1] ?? null;
      if (typeface === "+mj-lt") typeface = options.majorLatin;
      else if (typeface === "+mn-lt") typeface = options.minorLatin;
      if (!typeface || typeface.startsWith("+")) return full;
      const safeFace = typeface.replace(/"/g, "");
      return `<${tag}${attrs}>${inner}<a:ea typeface="${safeFace}"/></${tag}>`;
    }
  );

  xml = normalizeGroupsInXml(xml, options.isWps);
  return xml;
}

export async function inspectPptxPackage(
  buffer: ArrayBuffer
): Promise<ParsedPptxPackageInfo> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(buffer);

  const presXml = zip.files["ppt/presentation.xml"]
    ? await zip.files["ppt/presentation.xml"].async("text")
    : "";
  const presRelsXml = zip.files["ppt/_rels/presentation.xml.rels"]
    ? await zip.files["ppt/_rels/presentation.xml.rels"].async("text")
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

  let themeColors: Record<string, string> = {};
  const themeFiles = Object.keys(zip.files)
    .filter((f) => /^ppt\/theme\/theme\d*\.xml$/i.test(f))
    .sort();
  if (themeFiles.length > 0) {
    const themeXml = await zip.files[themeFiles[0]].async("text");
    themeColors = parseThemeColors(themeXml);
  }

  const slidePaths = getOrderedSlidePaths(zip.files, presXml, presRelsXml);
  const slideSpecs: ParsedPptxPackageInfo["slideSpecs"] = [];

  for (let idx = 0; idx < slidePaths.length; idx++) {
    const slidePath = slidePaths[idx];
    const slideXml = await zip.files[slidePath].async("text");
    const slideRelsPath = getRelsPath(slidePath);
    const slideRelsXml = zip.files[slideRelsPath]
      ? await zip.files[slideRelsPath].async("text")
      : "";
    const slideRels = parseXmlRels(slideRelsXml, slidePath);
    const slidePics = extractPicSpecsFromXml(slideXml, slideRels, "slide", {
      excludeGroups: true,
    });

    let layoutPath: string | null = null;
    for (const target of slideRels.values()) {
      if (target.includes("slideLayouts/")) {
        layoutPath = target;
        break;
      }
    }

    let layoutPics: XmlPicSpec[] = [];
    let masterPics: XmlPicSpec[] = [];
    let layoutBg: ResolvedSlideBackground = { type: "none" };
    let masterBg: ResolvedSlideBackground = { type: "none" };
    let colorMap: Record<string, string> = {};

    if (layoutPath && zip.files[layoutPath]) {
      const layoutXml = await zip.files[layoutPath].async("text");
      const layoutRelsPath = getRelsPath(layoutPath);
      const layoutRelsXml = zip.files[layoutRelsPath]
        ? await zip.files[layoutRelsPath].async("text")
        : "";
      const layoutRels = parseXmlRels(layoutRelsXml, layoutPath);
      layoutPics = extractPicSpecsFromXml(layoutXml, layoutRels, "layout", {
        excludeGroups: true,
      });

      let masterPath: string | null = null;
      for (const target of layoutRels.values()) {
        if (target.includes("slideMasters/")) {
          masterPath = target;
          break;
        }
      }

      if (masterPath && zip.files[masterPath]) {
        const masterXml = await zip.files[masterPath].async("text");
        const masterRelsPath = getRelsPath(masterPath);
        const masterRelsXml = zip.files[masterRelsPath]
          ? await zip.files[masterRelsPath].async("text")
          : "";
        const masterRels = parseXmlRels(masterRelsXml, masterPath);
        colorMap = parseColorMap(masterXml);
        masterPics = extractPicSpecsFromXml(masterXml, masterRels, "master", {
          excludeGroups: true,
        });

        let masterThemeColors = themeColors;
        for (const target of masterRels.values()) {
          if (target.includes("theme/") && zip.files[target]) {
            masterThemeColors = parseThemeColors(
              await zip.files[target].async("text")
            );
            break;
          }
        }
        themeColors = masterThemeColors;
        masterBg = parseSingleBgXml(
          masterXml,
          masterRels,
          mediaDataUris,
          themeColors,
          colorMap
        );
      }

      layoutBg = parseSingleBgXml(
        layoutXml,
        layoutRels,
        mediaDataUris,
        themeColors,
        colorMap
      );
    }

    const slideBg = parseSingleBgXml(
      slideXml,
      slideRels,
      mediaDataUris,
      themeColors,
      colorMap
    );
    const background =
      slideBg.type !== "none"
        ? slideBg
        : layoutBg.type !== "none"
          ? layoutBg
          : masterBg;

    slideSpecs.push({
      slideIndex: idx,
      slidePath,
      background,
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

export async function preparePptxPackageForPreview(buffer: ArrayBuffer): Promise<{
  normalizedBuffer: ArrayBuffer;
  pkgInfo: ParsedPptxPackageInfo;
}> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(buffer);

  // 1. Ensure ppt/presentation.xml has <p:sldSz> and <p:defaultTextStyle>
  if (zip.files["ppt/presentation.xml"]) {
    let presXml = await zip.files["ppt/presentation.xml"].async("text");
    if (!/<p:defaultTextStyle\b/i.test(presXml)) {
      presXml = presXml.replace(
        /<\/p:presentation>/i,
        "<p:defaultTextStyle/></p:presentation>"
      );
    }
    if (!/<p:sldSz\b/i.test(presXml)) {
      presXml = presXml.replace(
        /<\/p:presentation>/i,
        '<p:sldSz cx="12192000" cy="6858000"/></p:presentation>'
      );
    }
    zip.file("ppt/presentation.xml", presXml);
  }

  // 2. Detect WPS flag and theme fonts
  let isWps = false;
  if (zip.files["docProps/app.xml"]) {
    const appXml = await zip.files["docProps/app.xml"].async("text");
    isWps = /<Application\b[^>]*>[^<]*WPS/i.test(appXml);
  }

  let majorLatin: string | null = null;
  let minorLatin: string | null = null;
  const themeFiles = Object.keys(zip.files)
    .filter((f) => /^ppt\/theme\/theme\d*\.xml$/i.test(f))
    .sort();
  if (themeFiles.length > 0) {
    const themeXml = await zip.files[themeFiles[0]].async("text");
    const fonts = parseThemeFonts(themeXml);
    majorLatin = fonts.majorLatin;
    minorLatin = fonts.minorLatin;
  }

  // 3. Alias any ppt/media/* files whose filename does not start with "image"
  //    so pptx-preview._loadMedia (which filters startsWith("ppt/media/image")) loads them.
  const mediaAliases = new Map<string, string>();
  let aliasIdx = 1;
  for (const fileName of Object.keys(zip.files)) {
    if (
      fileName.startsWith("ppt/media/") &&
      !fileName.startsWith("ppt/media/image") &&
      !zip.files[fileName].dir
    ) {
      const ext = fileName.split(".").pop()?.toLowerCase() ?? "png";
      const aliased = `ppt/media/image_tv_${aliasIdx++}.${ext}`;
      const data = await zip.files[fileName].async("uint8array");
      zip.file(aliased, data);
      mediaAliases.set(fileName, aliased);
    }
  }

  // 4. Normalize all .rels files (update aliased media paths, normalize slashes)
  const relsValidIdsByPart = new Map<string, Set<string>>();
  for (const fileName of Object.keys(zip.files)) {
    if (!fileName.endsWith(".rels") || zip.files[fileName].dir) continue;
    const partPath = fileName
      .replace("/_rels/", "/")
      .replace(/\.rels$/i, "");
    let relsXml = await zip.files[fileName].async("text");

    if (mediaAliases.size > 0) {
      relsXml = relsXml.replace(
        /<Relationship\b([^>]*)\/?>/gi,
        (full, attrs: string) => {
          const targetMatch = /\bTarget="([^"]+)"/i.exec(attrs);
          if (!targetMatch) return full;
          const resolved = resolveOpcTarget(partPath, targetMatch[1]);
          const aliased = mediaAliases.get(resolved);
          if (!aliased) return full;
          const relTarget = partPath.startsWith("ppt/slides/") ||
            partPath.startsWith("ppt/slideLayouts/") ||
            partPath.startsWith("ppt/slideMasters/") ||
            partPath.startsWith("ppt/notesSlides/")
            ? `../media/${aliased.slice("ppt/media/".length)}`
            : `/${aliased}`;
          return full.replace(/\bTarget="[^"]+"/i, `Target="${relTarget}"`);
        }
      );
      zip.file(fileName, relsXml);
    }

    const validIds = new Set<string>();
    for (const entry of parseXmlRelsEntries(relsXml, partPath)) {
      if (entry.targetMode?.toLowerCase() !== "external") {
        validIds.add(entry.id);
      }
    }
    relsValidIdsByPart.set(partPath, validIds);
  }

  // 5. Build placeholder maps across masters and layouts, ensure .rels exist, and normalize XML
  const masterXfrmByPath = new Map<string, Map<string, string>>();
  const layoutPhByPath = new Map<string, Set<string>>();
  const layoutToMaster = new Map<string, string>();
  const slideToLayout = new Map<string, string>();

  const ensureRelsExists = async (partPath: string) => {
    const relsPath = getRelsPath(partPath);
    if (!zip.files[relsPath]) {
      zip.file(
        relsPath,
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>'
      );
    }
    return zip.files[relsPath].async("text");
  };

  for (const fileName of Object.keys(zip.files)) {
    if (zip.files[fileName].dir) continue;
    if (/^ppt\/slideMasters\/[^/]+\.xml$/i.test(fileName)) {
      await ensureRelsExists(fileName);
      const xml = await zip.files[fileName].async("text");
      const phMap = new Map<string, string>();
      for (const m of xml.matchAll(/<p:sp(?:\s[^>]*)?>[\s\S]*?<\/p:sp>/gi)) {
        const ph = /<p:ph\b([^>]*)\/?>/i.exec(m[0])?.[1];
        const xfrm = /<a:xfrm\b[\s\S]*?<\/a:xfrm>/i.exec(m[0])?.[0];
        if (!ph || !xfrm) continue;
        const t = /\btype="([^"]+)"/i.exec(ph)?.[1];
        const idx = /\bidx="([^"]+)"/i.exec(ph)?.[1];
        if (t && !phMap.has(`type:${t}`)) phMap.set(`type:${t}`, xfrm);
        if (idx && !phMap.has(`idx:${idx}`)) phMap.set(`idx:${idx}`, xfrm);
      }
      masterXfrmByPath.set(fileName, phMap);
    } else if (/^ppt\/slideLayouts\/[^/]+\.xml$/i.test(fileName)) {
      const relsXml = await ensureRelsExists(fileName);
      for (const target of parseXmlRels(relsXml, fileName).values()) {
        if (target.includes("slideMasters/")) {
          layoutToMaster.set(fileName, target);
          break;
        }
      }
      const xml = await zip.files[fileName].async("text");
      const phSet = new Set<string>();
      for (const m of xml.matchAll(/<p:sp(?:\s[^>]*)?>[\s\S]*?<\/p:sp>/gi)) {
        const ph = /<p:ph\b([^>]*)\/?>/i.exec(m[0])?.[1];
        if (!ph) continue;
        const t = /\btype="([^"]+)"/i.exec(ph)?.[1];
        const idx = /\bidx="([^"]+)"/i.exec(ph)?.[1];
        if (t) phSet.add(`type:${t}`);
        if (idx) phSet.add(`idx:${idx}`);
      }
      layoutPhByPath.set(fileName, phSet);
    } else if (/^ppt\/slides\/[^/]+\.xml$/i.test(fileName)) {
      const relsXml = await ensureRelsExists(fileName);
      for (const target of parseXmlRels(relsXml, fileName).values()) {
        if (target.includes("slideLayouts/")) {
          slideToLayout.set(fileName, target);
          break;
        }
      }
    }
  }

  for (const fileName of Object.keys(zip.files)) {
    if (zip.files[fileName].dir) continue;
    let layer: "master" | "layout" | "slide" | null = null;
    if (/^ppt\/slideMasters\/[^/]+\.xml$/i.test(fileName)) layer = "master";
    else if (/^ppt\/slideLayouts\/[^/]+\.xml$/i.test(fileName)) layer = "layout";
    else if (/^ppt\/slides\/[^/]+\.xml$/i.test(fileName)) layer = "slide";
    if (!layer) continue;

    const rawXml = await zip.files[fileName].async("text");
    const validEmbedIds = relsValidIdsByPart.get(fileName) ?? new Set<string>();
    const layoutPath = layer === "slide" ? slideToLayout.get(fileName) : undefined;
    const masterPath = layoutPath ? layoutToMaster.get(layoutPath) : undefined;
    const normalizedXml = normalizeSlideOrTemplateXml(rawXml, {
      layer,
      isWps,
      majorLatin,
      minorLatin,
      validEmbedIds,
      layoutPlaceholders: layoutPath ? layoutPhByPath.get(layoutPath) : undefined,
      masterXfrmByPh: masterPath ? masterXfrmByPath.get(masterPath) : undefined,
    });
    zip.file(fileName, normalizedXml);
  }

  const normalizedBuffer = await zip.generateAsync({ type: "arraybuffer" });
  const pkgInfo = await inspectPptxPackage(normalizedBuffer);
  return { normalizedBuffer, pkgInfo };
}
