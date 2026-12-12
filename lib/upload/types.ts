import { UnsupportedMediaTypeError } from "@/lib/authz/errors";

export const INLINE_SAFE_MIME_TYPES = new Set<string>([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/json",
  "video/mp4",
]);

export const CLIENT_RENDERED_OFFICE_MIME_TYPES = new Set<string>([
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

export function isClientRenderedOfficeMimeType(mimeType: string): boolean {
  return CLIENT_RENDERED_OFFICE_MIME_TYPES.has(mimeType);
}

export function isViewableMimeType(mimeType: string): boolean {
  return (
    INLINE_SAFE_MIME_TYPES.has(mimeType) ||
    CLIENT_RENDERED_OFFICE_MIME_TYPES.has(mimeType)
  );
}

export const ALLOWED_UPLOAD_MIME_TYPES = new Set<string>([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/csv",
  "application/json",
  "text/markdown",
  "application/zip",
  "video/mp4",
]);

const MIME_ALIASES: Record<string, string> = {
  "image/jpg": "image/jpeg",
  "text/x-markdown": "text/markdown",
  "application/csv": "text/csv",
  "text/json": "application/json",
  "application/x-zip-compressed": "application/zip",
  "application/x-zip": "application/zip",
  "application/mp4": "video/mp4",
};

const EXTENSION_TO_MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".xls": "application/vnd.ms-excel",
  ".xlsx":
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".txt": "text/plain",
  ".csv": "text/csv",
  ".json": "application/json",
  ".md": "text/markdown",
  ".markdown": "text/markdown",
  ".zip": "application/zip",
  ".mp4": "video/mp4",
};

const OLE2_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04];
const ZIP_EMPTY_MAGIC = [0x50, 0x4b, 0x05, 0x06];

export function isInlineSafeMimeType(mimeType: string): boolean {
  return INLINE_SAFE_MIME_TYPES.has(mimeType);
}

function hasMagicBytes(buf: Buffer, signature: number[]): boolean {
  if (buf.length < signature.length) return false;
  return signature.every((byte, idx) => buf[idx] === byte);
}

function hasMp4FtypSignature(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  const boxSize = buf.readUInt32BE(0);
  if (boxSize < 12) return false;
  if (buf.subarray(4, 8).toString("ascii") !== "ftyp") return false;
  const majorBrand = buf.subarray(8, 12).toString("ascii");
  return majorBrand !== "qt  ";
}

function isLikelyPlainText(buf: Buffer): boolean {
  if (buf.length === 0) return false;
  const sample = buf.subarray(0, Math.min(buf.length, 4096));
  for (let i = 0; i < sample.length; i++) {
    if (sample[i] === 0x00) return false;
  }
  return true;
}

function getFileExtension(filename?: string): string {
  if (!filename) return "";
  const idx = filename.lastIndexOf(".");
  if (idx === -1) return "";
  return filename.slice(idx).toLowerCase();
}

export function resolveUploadMimeType(
  declaredMime: string,
  filename?: string
): string {
  const base = declaredMime.split(";")[0].trim().toLowerCase();
  const aliased = MIME_ALIASES[base] ?? base;
  const ext = getFileExtension(filename);

  // Windows browsers often send .csv with application/vnd.ms-excel
  if (ext === ".csv" && aliased === "application/vnd.ms-excel") {
    return "text/csv";
  }

  // Browsers on Windows often send "" or application/octet-stream for .md, .json, etc.
  if (
    (!aliased || aliased === "application/octet-stream") &&
    ext &&
    EXTENSION_TO_MIME[ext]
  ) {
    return EXTENSION_TO_MIME[ext];
  }

  return aliased;
}

/**
 * Validates that the declared MIME type is allow-listed and matches magic bytes
 * (where applicable) so attackers cannot upload HTML/JS/SVG disguised as safe types.
 */
export function validateMimeAndMagicBytes(
  declaredMime: string,
  buffer: Buffer,
  filename?: string
): string {
  const normalized = resolveUploadMimeType(declaredMime, filename);

  if (!ALLOWED_UPLOAD_MIME_TYPES.has(normalized)) {
    throw new UnsupportedMediaTypeError(
      `File type '${normalized || "unknown"}' is not allowed`
    );
  }

  if (normalized === "application/pdf") {
    if (!hasMagicBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
      throw new UnsupportedMediaTypeError("Invalid PDF file signature");
    }
  } else if (normalized === "image/png") {
    if (
      !hasMagicBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    ) {
      throw new UnsupportedMediaTypeError("Invalid PNG file signature");
    }
  } else if (normalized === "image/jpeg") {
    if (!hasMagicBytes(buffer, [0xff, 0xd8, 0xff])) {
      throw new UnsupportedMediaTypeError("Invalid JPEG file signature");
    }
  } else if (
    normalized === "application/msword" ||
    normalized === "application/vnd.ms-excel" ||
    normalized === "application/vnd.ms-powerpoint"
  ) {
    if (!hasMagicBytes(buffer, OLE2_MAGIC)) {
      throw new UnsupportedMediaTypeError("Invalid Office (.doc/.xls/.ppt) file signature");
    }
  } else if (
    normalized ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    normalized ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    normalized ===
      "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  ) {
    if (!hasMagicBytes(buffer, ZIP_MAGIC)) {
      throw new UnsupportedMediaTypeError("Invalid Office (.docx/.xlsx/.pptx) file signature");
    }
  } else if (normalized === "application/zip") {
    if (
      !hasMagicBytes(buffer, ZIP_MAGIC) &&
      !hasMagicBytes(buffer, ZIP_EMPTY_MAGIC)
    ) {
      throw new UnsupportedMediaTypeError("Invalid archive file signature");
    }
  } else if (normalized === "video/mp4") {
    if (!hasMp4FtypSignature(buffer)) {
      throw new UnsupportedMediaTypeError("Invalid MP4 video file signature");
    }
  } else if (
    normalized === "text/plain" ||
    normalized === "text/csv" ||
    normalized === "text/markdown" ||
    normalized === "application/json"
  ) {
    if (!isLikelyPlainText(buffer)) {
      throw new UnsupportedMediaTypeError("Binary content is not valid text");
    }
  }

  return normalized;
}
