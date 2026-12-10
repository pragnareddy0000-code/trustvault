import zlib from "node:zlib";

export type ExtractedPreview =
  | {
      kind: "slides";
      slides: Array<{ number: number; paragraphs: string[] }>;
    }
  | {
      kind: "document";
      paragraphs: string[];
    }
  | {
      kind: "sheets";
      sheets: Array<{ name: string; rows: string[][] }>;
    }
  | {
      kind: "archive";
      entries: Array<{ name: string; sizeBytes: number }>;
    };

interface ZipEntryMeta {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

const MAX_ENTRIES = 250;
const MAX_DECOMPRESSED_BYTES = 10 * 1024 * 1024; // 10 MB cap against zip bombs

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) =>
      String.fromCodePoint(Number.parseInt(code, 10))
    )
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) =>
      String.fromCodePoint(Number.parseInt(hex, 16))
    );
}

function parseZipDirectory(buf: Buffer): ZipEntryMeta[] {
  const minOffset = Math.max(0, buf.length - 65_557);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error("Invalid ZIP structure");
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const entries: ZipEntryMeta[] = [];

  let pos = cdOffset;
  const limit = Math.min(totalEntries, MAX_ENTRIES);
  for (let i = 0; i < limit; i++) {
    if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== 0x02014b50) {
      break;
    }
    const method = buf.readUInt16LE(pos + 10);
    const compressedSize = buf.readUInt32LE(pos + 20);
    const uncompressedSize = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);
    const name = buf.toString("utf8", pos + 46, pos + 46 + nameLen);

    entries.push({
      name,
      method,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });
    pos += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

function readZipEntry(buf: Buffer, entry: ZipEntryMeta): Buffer {
  if (entry.uncompressedSize > MAX_DECOMPRESSED_BYTES) {
    throw new Error("Entry exceeds preview size limit");
  }
  const off = entry.localHeaderOffset;
  if (off + 30 > buf.length || buf.readUInt32LE(off) !== 0x04034b50) {
    throw new Error("Invalid ZIP local header");
  }
  const nameLen = buf.readUInt16LE(off + 26);
  const extraLen = buf.readUInt16LE(off + 28);
  const dataStart = off + 30 + nameLen + extraLen;
  const slice = buf.subarray(dataStart, dataStart + entry.compressedSize);

  if (entry.method === 0) {
    return slice;
  }
  if (entry.method === 8) {
    return zlib.inflateRawSync(slice, {
      maxOutputLength: MAX_DECOMPRESSED_BYTES,
    });
  }
  throw new Error(`Unsupported ZIP compression method ${entry.method}`);
}

function extractParagraphsFromTag(
  xml: string,
  paragraphRegex: RegExp,
  textRunRegex: RegExp
): string[] {
  const paragraphs: string[] = [];
  for (const pMatch of xml.matchAll(paragraphRegex)) {
    const pBody = pMatch[0];
    const parts: string[] = [];
    for (const tMatch of pBody.matchAll(textRunRegex)) {
      parts.push(decodeXmlEntities(tMatch[1]));
    }
    const line = parts.join("").trim();
    if (line) {
      paragraphs.push(line);
    }
  }
  return paragraphs;
}

function extractPptxPreview(buf: Buffer, entries: ZipEntryMeta[]): ExtractedPreview {
  const slideEntries = entries
    .map((e) => {
      const m = /^ppt\/slides\/slide(\d+)\.xml$/i.exec(e.name);
      return m ? { entry: e, num: Number.parseInt(m[1], 10) } : null;
    })
    .filter((v): v is { entry: ZipEntryMeta; num: number } => v !== null)
    .sort((a, b) => a.num - b.num)
    .slice(0, 60);

  const slides = slideEntries.map(({ entry, num }) => {
    const xml = readZipEntry(buf, entry).toString("utf8");
    const paragraphs = extractParagraphsFromTag(
      xml,
      /<a:p\b[^>]*>[\s\S]*?<\/a:p>/g,
      /<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g
    );
    return { number: num, paragraphs };
  });

  return { kind: "slides", slides };
}

function extractDocxPreview(buf: Buffer, entries: ZipEntryMeta[]): ExtractedPreview {
  const docEntry = entries.find((e) => e.name === "word/document.xml");
  if (!docEntry) {
    return { kind: "document", paragraphs: [] };
  }
  const xml = readZipEntry(buf, docEntry).toString("utf8");
  const paragraphs = extractParagraphsFromTag(
    xml,
    /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g,
    /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g
  ).slice(0, 500);

  return { kind: "document", paragraphs };
}

function extractXlsxPreview(buf: Buffer, entries: ZipEntryMeta[]): ExtractedPreview {
  const sharedStringsEntry = entries.find(
    (e) => e.name === "xl/sharedStrings.xml"
  );
  const sharedStrings: string[] = [];
  if (sharedStringsEntry) {
    const ssXml = readZipEntry(buf, sharedStringsEntry).toString("utf8");
    for (const siMatch of ssXml.matchAll(/<si\b[^>]*>[\s\S]*?<\/si>/g)) {
      const textParts: string[] = [];
      for (const tMatch of siMatch[0].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) {
        textParts.push(decodeXmlEntities(tMatch[1]));
      }
      sharedStrings.push(textParts.join(""));
    }
  }

  const sheetEntries = entries
    .map((e) => {
      const m = /^xl\/worksheets\/sheet(\d+)\.xml$/i.exec(e.name);
      return m ? { entry: e, num: Number.parseInt(m[1], 10) } : null;
    })
    .filter((v): v is { entry: ZipEntryMeta; num: number } => v !== null)
    .sort((a, b) => a.num - b.num)
    .slice(0, 10);

  const sheets = sheetEntries.map(({ entry, num }) => {
    const xml = readZipEntry(buf, entry).toString("utf8");
    const rows: string[][] = [];
    for (const rowMatch of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      if (rows.length >= 100) break;
      const cells: string[] = [];
      for (const cellMatch of rowMatch[1].matchAll(
        /<c\b([^>]*)>([\s\S]*?)<\/c>/g
      )) {
        const attrs = cellMatch[1];
        const body = cellMatch[2];
        const typeMatch = /\bt="([^"]+)"/.exec(attrs);
        const cellType = typeMatch?.[1] ?? "";
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body);
        const isMatch = /<t\b[^>]*>([\s\S]*?)<\/t>/.exec(body);

        if (cellType === "s" && vMatch) {
          const idx = Number.parseInt(vMatch[1], 10);
          cells.push(sharedStrings[idx] ?? "");
        } else if (cellType === "inlineStr" && isMatch) {
          cells.push(decodeXmlEntities(isMatch[1]));
        } else if (vMatch) {
          cells.push(decodeXmlEntities(vMatch[1]));
        } else {
          cells.push("");
        }
      }
      if (cells.some((c) => c !== "")) {
        rows.push(cells.slice(0, 25));
      }
    }
    return { name: `Sheet ${num}`, rows };
  });

  return { kind: "sheets", sheets };
}

function extractReadableTextFromBinaryOffice(buf: Buffer): string[] {
  const results: string[] = [];
  const seen = new Set<string>();

  const addCandidate = (raw: string) => {
    const cleaned = raw.replace(/\s+/g, " ").trim();
    if (cleaned.length < 4) return;
    if (/^(Root Entry|SummaryInformation|DocumentSummaryInformation|WordDocument|PowerPoint Document|Workbook|Current User|Pictures|Normal\.dotm|Times New Roman|Calibri|Arial)$/i.test(cleaned)) {
      return;
    }
    if (!/[a-zA-Z0-9]{2,}/.test(cleaned)) return;
    if (!seen.has(cleaned)) {
      seen.add(cleaned);
      results.push(cleaned);
    }
  };

  // Scan UTF-16LE runs (used by .doc/.ppt/.xls internal text records)
  let currentUtf16 = "";
  for (let i = 0; i + 1 < buf.length; i += 2) {
    const code = buf.readUInt16LE(i);
    if (
      (code >= 0x20 && code <= 0x7e) ||
      code === 0x0a ||
      code === 0x0d ||
      code === 0x09
    ) {
      currentUtf16 += String.fromCharCode(code);
    } else {
      if (currentUtf16.length >= 6) {
        addCandidate(currentUtf16);
      }
      currentUtf16 = "";
    }
    if (results.length >= 250) break;
  }
  if (currentUtf16.length >= 6) {
    addCandidate(currentUtf16);
  }

  // Fallback: scan printable ASCII runs if UTF-16LE yielded very little
  if (results.length < 5) {
    let currentAscii = "";
    for (let i = 0; i < buf.length; i++) {
      const b = buf[i];
      if ((b >= 0x20 && b <= 0x7e) || b === 0x0a || b === 0x0d || b === 0x09) {
        currentAscii += String.fromCharCode(b);
      } else {
        if (currentAscii.length >= 8) {
          addCandidate(currentAscii);
        }
        currentAscii = "";
      }
      if (results.length >= 250) break;
    }
    if (currentAscii.length >= 8) {
      addCandidate(currentAscii);
    }
  }

  return results;
}

function extractLegacyPptRecords(buf: Buffer): string[] {
  const texts: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i + 8 <= buf.length; i++) {
    const verInst = buf.readUInt16LE(i);
    const recType = buf.readUInt16LE(i + 2);
    const recLen = buf.readUInt32LE(i + 4);
    if (recLen === 0 || recLen > 65_536 || i + 8 + recLen > buf.length) {
      continue;
    }
    // PowerPoint TextCharsAtom (0x0FA0) = UTF-16LE, TextBytesAtom (0x0FA8) = Latin-1
    if (recType === 0x0fa0 && (verInst & 0x0f) === 0 && recLen % 2 === 0) {
      const str = buf
        .subarray(i + 8, i + 8 + recLen)
        .toString("utf16le")
        .replace(/[\r\x0b]+/g, "\n")
        .trim();
      if (str && !seen.has(str)) {
        seen.add(str);
        texts.push(str);
      }
      i += 7 + recLen;
    } else if (recType === 0x0fa8 && (verInst & 0x0f) === 0) {
      const str = buf
        .subarray(i + 8, i + 8 + recLen)
        .toString("latin1")
        .replace(/[\r\x0b]+/g, "\n")
        .trim();
      if (str && !seen.has(str)) {
        seen.add(str);
        texts.push(str);
      }
      i += 7 + recLen;
    }
  }
  return texts;
}

export function extractOfficeOrZipPreview(
  mimeType: string,
  buffer: Buffer
): ExtractedPreview | null {
  if (
    mimeType === "application/msword" ||
    mimeType === "application/vnd.ms-excel" ||
    mimeType === "application/vnd.ms-powerpoint"
  ) {
    const paragraphs =
      mimeType === "application/vnd.ms-powerpoint"
        ? extractLegacyPptRecords(buffer)
        : [];
    const finalParagraphs =
      paragraphs.length > 0
        ? paragraphs
        : extractReadableTextFromBinaryOffice(buffer);

    return {
      kind: "document",
      paragraphs:
        finalParagraphs.length > 0
          ? finalParagraphs
          : ["(No extractable text found in legacy Office file)"],
    };
  }

  if (
    mimeType !==
      "application/vnd.openxmlformats-officedocument.presentationml.presentation" &&
    mimeType !==
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" &&
    mimeType !==
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" &&
    mimeType !== "application/zip"
  ) {
    return null;
  }

  const entries = parseZipDirectory(buffer);

  if (
    mimeType ===
    "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  ) {
    return extractPptxPreview(buffer, entries);
  }
  if (
    mimeType ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return extractDocxPreview(buffer, entries);
  }
  if (
    mimeType ===
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  ) {
    return extractXlsxPreview(buffer, entries);
  }

  return {
    kind: "archive",
    entries: entries
      .filter((e) => !e.name.endsWith("/"))
      .slice(0, 100)
      .map((e) => ({ name: e.name, sizeBytes: e.uncompressedSize })),
  };
}
