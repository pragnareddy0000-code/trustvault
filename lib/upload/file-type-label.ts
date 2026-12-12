const MIME_TYPE_LABELS: Record<string, string> = {
  "application/pdf": "PDF Document (.pdf)",
  "image/png": "PNG Image (.png)",
  "image/jpeg": "JPEG Image (.jpg)",
  "application/vnd.ms-powerpoint": "PowerPoint Presentation (.ppt)",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    "PowerPoint Presentation (.pptx)",
  "application/vnd.ms-excel": "Excel Spreadsheet (.xls)",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
    "Excel Spreadsheet (.xlsx)",
  "application/msword": "Word Document (.doc)",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "Word Document (.docx)",
  "text/plain": "Plain Text (.txt)",
  "text/csv": "CSV Spreadsheet (.csv)",
  "application/json": "JSON File (.json)",
  "text/markdown": "Markdown Document (.md)",
  "application/zip": "ZIP Archive (.zip)",
  "video/mp4": "MP4 Video (.mp4)",
};

export function formatFileTypeLabel(
  mimeType: string,
  filename?: string
): string {
  const normalized = mimeType.split(";")[0].trim().toLowerCase();
  if (MIME_TYPE_LABELS[normalized]) {
    return MIME_TYPE_LABELS[normalized];
  }

  if (filename) {
    const dotIdx = filename.lastIndexOf(".");
    if (dotIdx !== -1 && dotIdx < filename.length - 1) {
      const ext = filename.slice(dotIdx + 1).toUpperCase();
      return `${ext} File (.${ext.toLowerCase()})`;
    }
  }

  return mimeType || "Unknown file";
}
