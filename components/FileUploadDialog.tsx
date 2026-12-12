"use client";

import { useState, type FormEvent } from "react";
import { Upload, X } from "lucide-react";
import { NativeDialog } from "@/components/ui/NativeDialog";
import {
  FileUpload,
  FileUploadDropzone,
  FileUploadItem,
  FileUploadItemDelete,
  FileUploadItemMetadata,
  FileUploadItemPreview,
  FileUploadList,
  FileUploadTrigger,
} from "@/components/ui/file-upload";
import { SelectDropdown } from "@/components/ui/SelectDropdown";
import { useBroadcastLiveEvent } from "@/components/RealtimeProvider";

const ACCEPTED_EXTENSIONS = new Set([
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".ppt",
  ".pptx",
  ".xls",
  ".xlsx",
  ".doc",
  ".docx",
  ".txt",
  ".csv",
  ".json",
  ".md",
  ".markdown",
  ".zip",
  ".mp4",
]);

const ACCEPTED_INPUT = [...ACCEPTED_EXTENSIONS, "video/mp4"].join(",");
const MAX_BYTES = 4 * 1024 * 1024;

interface FileUploadDialogProps {
  open: boolean;
  defaultFolderId?: string | null;
  folders?: Array<{ id: string; name: string }>;
  onClose: () => void;
  onUploaded?: (doc: { id: string; title: string; folderId?: string | null }) => void;
}

export function FileUploadDialog({
  open,
  defaultFolderId = null,
  folders = [],
  onClose,
  onUploaded,
}: FileUploadDialogProps) {
  if (!open) return null;
  return (
    <FileUploadDialogContent
      defaultFolderId={defaultFolderId}
      folders={folders}
      onClose={onClose}
      onUploaded={onUploaded}
    />
  );
}

function FileUploadDialogContent({
  defaultFolderId = null,
  folders = [],
  onClose,
  onUploaded,
}: Omit<FileUploadDialogProps, "open">) {
  const [files, setFiles] = useState<File[]>([]);
  const [title, setTitle] = useState("");
  const [folderId, setFolderId] = useState<string>(defaultFolderId ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const broadcast = useBroadcastLiveEvent();

  function resetAndClose() {
    if (submitting) return;
    setFiles([]);
    setTitle("");
    setError(null);
    onClose();
  }

  function handleValidate(file: File): string | null {
    if (file.size === 0) {
      return "Uploaded file must not be empty.";
    }
    if (file.size > MAX_BYTES) {
      return "File exceeds the 4 MB maximum upload size.";
    }
    const dotIdx = file.name.lastIndexOf(".");
    const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : "";
    if (!ACCEPTED_EXTENSIONS.has(ext)) {
      return `Unsupported file type (${ext || "unknown"}).`;
    }
    return null;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const file = files[0];
    if (!file) {
      setError("Please select or drop a file to upload.");
      return;
    }

    const validationError = handleValidate(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (title.trim()) {
        formData.append("title", title.trim());
      }
      if (folderId) {
        formData.append("folderId", folderId);
      }

      const res = await fetch("/api/documents", {
        method: "POST",
        body: formData,
      });

      const body = await res.json();
      if (!res.ok) {
        setError(body?.error?.message || "Upload failed");
        return;
      }

      broadcast({ type: "document:created", documentId: body.document.id });
      broadcast({ type: "audit:created", documentId: body.document.id });
      setFiles([]);
      setTitle("");
      setError(null);
      onUploaded?.({
        id: body.document.id,
        title: body.document.title,
        folderId: body.document.folderId ?? null,
      });
      onClose();
    } catch {
      setError("Network error while uploading document.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <NativeDialog
      open
      ariaLabelledBy="tv-upload-dialog-title"
      disableClose={submitting}
      className="max-w-lg"
      onClose={resetAndClose}
    >
      <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="tv-upload-dialog-title"
              className="text-[18px] font-semibold text-[#111111]"
            >
              Upload documents
            </h2>
            <p className="mt-1 text-[13px] text-[#667085]">
              Add files to your TrustVault workspace. Uploaded files remain
              private until you share them.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={resetAndClose}
            aria-label="Close upload dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#667085] transition hover:bg-[#F5F5F5] hover:text-[#111111] disabled:opacity-50"
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="tv-upload-title"
              className="block text-[12px] font-medium text-[#111111]"
            >
              Document title (optional)
            </label>
            <input
              id="tv-upload-title"
              type="text"
              maxLength={180}
              disabled={submitting}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Defaults to file name if left blank"
              className="tv-input mt-1.5"
            />
          </div>

          {folders.length > 0 && (
            <div>
              <label
                htmlFor="tv-upload-folder"
                className="block text-[12px] font-medium text-[#111111]"
              >
                Folder
              </label>
              <SelectDropdown
                id="tv-upload-folder"
                ariaLabel="Select folder"
                disabled={submitting}
                value={folderId}
                options={[
                  { value: "", label: "Vault Root (no folder)" },
                  ...folders.map((folder) => ({
                    value: folder.id,
                    label: folder.name,
                  })),
                ]}
                onChange={setFolderId}
                className="mt-1.5 min-h-[40px] w-full"
              />
            </div>
          )}

          <FileUpload
            value={files}
            onValueChange={(nextFiles) => {
              setError(null);
              setFiles(nextFiles.slice(-1));
            }}
            onFileValidate={handleValidate}
            onFileReject={(_file, message) => {
              setError(message);
            }}
            accept={ACCEPTED_INPUT}
            maxFiles={1}
            maxSize={MAX_BYTES}
            disabled={submitting}
          >
            <FileUploadDropzone className="cursor-pointer rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-4 py-7 text-center transition hover:border-[#2B2644]/50 hover:bg-[#ECEAF2]/40 data-[dragging]:border-[#2B2644] data-[dragging]:bg-[#ECEAF2]/70 data-[invalid]:border-[#DC2626] data-[invalid]:bg-[#FEF2F2]">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#2B2644]">
                <Upload size={18} strokeWidth={1.75} aria-hidden="true" />
              </div>
              <p className="mt-3 text-[13px] font-semibold text-[#111111]">
                Drag and drop a file here
              </p>
              <p className="mt-1 text-[12px] text-[#667085]">
                or choose a file from your device (max 4 MB)
              </p>
              <FileUploadTrigger asChild>
                <button
                  type="button"
                  disabled={submitting}
                  className="tv-btn-secondary mt-3 min-h-[34px] px-3.5 text-[12px]"
                >
                  Browse Files
                </button>
              </FileUploadTrigger>
            </FileUploadDropzone>

            <FileUploadList className="mt-3">
              {files.map((file) => (
                <FileUploadItem
                  key={`${file.name}-${file.size}-${file.lastModified}`}
                  value={file}
                  className="flex items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2.5"
                >
                  <FileUploadItemPreview className="h-9 w-9 rounded-lg border border-[#E5E7EB] bg-white text-[#2B2644]" />
                  <FileUploadItemMetadata />
                  <FileUploadItemDelete asChild>
                    <button
                      type="button"
                      disabled={submitting}
                      aria-label={`Remove ${file.name}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#667085] transition hover:bg-white hover:text-[#DC2626] disabled:opacity-50"
                    >
                      <X size={14} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </FileUploadItemDelete>
                </FileUploadItem>
              ))}
            </FileUploadList>
          </FileUpload>

          <p className="text-[11px] leading-relaxed text-[#98A2B3]">
            Supported formats: PDF, PNG, JPEG, MP4, DOC/DOCX, XLS/XLSX,
            PPT/PPTX, TXT, CSV, JSON, MD, ZIP. Maximum file size: 4 MB.
          </p>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-[#E5E7EB] pt-4">
            <button
              type="button"
              disabled={submitting}
              onClick={resetAndClose}
              className="tv-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || files.length === 0}
              className="tv-btn-primary"
            >
              <Upload size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>{submitting ? "Uploading..." : "Upload"}</span>
            </button>
          </div>
        </form>
    </NativeDialog>
  );
}
