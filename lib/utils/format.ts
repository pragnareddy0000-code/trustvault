export type FileCategory =
  | "pdf"
  | "word"
  | "excel"
  | "powerpoint"
  | "image"
  | "video"
  | "text"
  | "archive"
  | "other";

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDateTime(iso: string | Date): string {
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDateShort(iso: string | Date): string {
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateDayMonthYear(iso: string | Date): string {
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatRelativeTime(iso: string, nowMs: number): string {
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return iso;
  const diffSec = Math.floor((nowMs - target) / 1000);
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDateShort(iso);
}

export function getFileExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  if (idx === -1 || idx === filename.length - 1) return "";
  return filename.slice(idx + 1).toUpperCase();
}

export function getFileCategory(
  mimeType: string,
  filename?: string
): FileCategory {
  const mime = mimeType.split(";")[0].trim().toLowerCase();
  const ext = filename ? getFileExtension(filename).toLowerCase() : "";

  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (
    mime === "application/msword" ||
    mime ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    ext === "doc" ||
    ext === "docx"
  ) {
    return "word";
  }
  if (
    mime === "application/vnd.ms-excel" ||
    mime ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    mime === "text/csv" ||
    ext === "xls" ||
    ext === "xlsx" ||
    ext === "csv"
  ) {
    return "excel";
  }
  if (
    mime === "application/vnd.ms-powerpoint" ||
    mime ===
      "application/vnd.openxmlformats-officedocument.presentationml.presentation" ||
    ext === "ppt" ||
    ext === "pptx"
  ) {
    return "powerpoint";
  }
  if (mime.startsWith("image/") || ["png", "jpg", "jpeg", "webp"].includes(ext)) {
    return "image";
  }
  if (mime === "video/mp4" || mime.startsWith("video/") || ext === "mp4") {
    return "video";
  }
  if (mime === "application/zip" || ext === "zip") return "archive";
  if (
    mime.startsWith("text/") ||
    mime === "application/json" ||
    ["txt", "md", "markdown", "json"].includes(ext)
  ) {
    return "text";
  }
  return "other";
}

export interface FileTypeStyle {
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  label: string;
}

const MIME_TYPE_BADGES: Record<string, string> = {
  "application/pdf": "PDF",
  "image/png": "PNG",
  "image/jpeg": "JPG",
  "image/jpg": "JPG",
  "image/webp": "WEBP",
  "application/vnd.ms-powerpoint": "PPT",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    "PPTX",
  "application/vnd.ms-excel": "XLS",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "XLSX",
  "application/msword": "DOC",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "DOCX",
  "text/plain": "TXT",
  "text/csv": "CSV",
  "application/csv": "CSV",
  "application/json": "JSON",
  "text/json": "JSON",
  "text/markdown": "MD",
  "text/x-markdown": "MD",
  "application/zip": "ZIP",
  "application/x-zip-compressed": "ZIP",
  "application/x-zip": "ZIP",
  "video/mp4": "MP4",
  "application/mp4": "MP4",
};

const EXTENSION_BADGE_ALIASES: Record<string, string> = {
  MARKDOWN: "MD",
  JPEG: "JPG",
};

/**
 * Returns a short (up to 4-character) badge code for file type icons so
 * long extensions (e.g. ".markdown") or category names (e.g. "Image" -> "IMA")
 * never overflow or mislabel the badge.
 */
export function getFileBadgeText(
  mimeType: string,
  filename?: string
): string {
  const normalizedMime = mimeType.split(";")[0].trim().toLowerCase();
  if (MIME_TYPE_BADGES[normalizedMime]) {
    return MIME_TYPE_BADGES[normalizedMime];
  }

  if (filename) {
    const ext = getFileExtension(filename);
    if (ext) {
      const mapped = EXTENSION_BADGE_ALIASES[ext] ?? ext;
      return mapped.length <= 4 ? mapped : mapped.slice(0, 3);
    }
  }

  return getFileTypeStyle(mimeType, filename).label.slice(0, 3).toUpperCase();
}

export function getFileTypeStyle(
  mimeType: string,
  filename?: string
): FileTypeStyle {
  const category = getFileCategory(mimeType, filename);
  switch (category) {
    case "pdf":
      return {
        badgeBg: "bg-[#FEF2F2]",
        badgeText: "text-[#DC2626]",
        badgeBorder: "border-[#FECACA]",
        label: "PDF",
      };
    case "word":
      return {
        badgeBg: "bg-[#EFF6FF]",
        badgeText: "text-[#2563EB]",
        badgeBorder: "border-[#BFDBFE]",
        label: "Word",
      };
    case "excel":
      return {
        badgeBg: "bg-[#F0FDF4]",
        badgeText: "text-[#15803D]",
        badgeBorder: "border-[#BBF7D0]",
        label: "Excel",
      };
    case "image":
      return {
        badgeBg: "bg-[#ECEAF2]",
        badgeText: "text-[#2B2644]",
        badgeBorder: "border-[#DDD6FE]",
        label: "Image",
      };
    case "video":
      return {
        badgeBg: "bg-[#EEF2FF]",
        badgeText: "text-[#4F46E5]",
        badgeBorder: "border-[#C7D2FE]",
        label: "Video",
      };
    case "powerpoint":
      return {
        badgeBg: "bg-[#FFFBEB]",
        badgeText: "text-[#D97706]",
        badgeBorder: "border-[#FDE68A]",
        label: "Slides",
      };
    default:
      return {
        badgeBg: "bg-[#F3F4F6]",
        badgeText: "text-[#667085]",
        badgeBorder: "border-[#E5E7EB]",
        label: category === "archive" ? "Archive" : "Document",
      };
  }
}

export function getInitials(name?: string | null, email?: string): string {
  const source = name?.trim() || email?.trim() || "TV";
  if (name?.trim()) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}
