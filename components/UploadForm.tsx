"use client";

import { useState, type FormEvent } from "react";
import { Upload, X } from "lucide-react";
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
import { useBroadcastLiveEvent } from "@/components/RealtimeProvider";

interface UploadFormProps {
  onUploaded?: () => void;
}

const ACCEPTED_TYPES =
  ".pdf,.png,.jpg,.jpeg,.ppt,.pptx,.xls,.xlsx,.doc,.docx,.txt,.csv,.json,.md,.markdown,.zip,.mp4,video/mp4";

const MAX_BYTES = 4 * 1024 * 1024;

export function UploadForm({ onUploaded }: UploadFormProps) {
  const [title, setTitle] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const broadcast = useBroadcastLiveEvent();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const file = files[0];
    if (!file) {
      setError("Please select or drop a file to upload.");
      return;
    }

    if (file.size > MAX_BYTES) {
      setError("File exceeds the 4 MB maximum upload size.");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (title.trim()) {
        formData.append("title", title.trim());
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

      setTitle("");
      setFiles([]);
      setSuccess(`Uploaded "${body.document.title}" securely.`);
      broadcast({ type: "document:created", documentId: body.document.id });
      broadcast({ type: "audit:created", documentId: body.document.id });
      onUploaded?.();
    } catch {
      setError("Network error while uploading document.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="tv-card p-6">
      <h2 className="text-[16px] font-semibold text-[#111111]">
        Upload private document
      </h2>
      <p className="mt-1 text-[13px] text-[#667085]">
        Max 4 MB. Allowed: PDF, PNG, JPEG, MP4, PPT/PPTX, XLS/XLSX, DOC/DOCX,
        TXT, CSV, JSON, MD, ZIP. Private by default.
      </p>

      <div className="mt-4 space-y-4">
        <div>
          <label
            htmlFor="doc-title"
            className="block text-[12px] font-medium text-[#111111]"
          >
            Document title (optional)
          </label>
          <input
            id="doc-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Q4 Security Review"
            className="tv-input mt-1.5 max-w-md"
          />
        </div>

        <FileUpload
          value={files}
          onValueChange={(nextFiles) => {
            setError(null);
            setSuccess(null);
            setFiles(nextFiles.slice(-1));
          }}
          onFileReject={(_file, msg) => setError(msg)}
          accept={ACCEPTED_TYPES}
          maxFiles={1}
          maxSize={MAX_BYTES}
          disabled={submitting}
        >
          <FileUploadDropzone className="cursor-pointer rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-4 py-6 text-center transition hover:border-[#2B2644]/50 hover:bg-[#ECEAF2]/40 data-[dragging]:border-[#2B2644] data-[dragging]:bg-[#ECEAF2]/70">
            <Upload
              size={20}
              strokeWidth={1.75}
              aria-hidden="true"
              className="mx-auto text-[#2B2644]"
            />
            <p className="mt-2 text-[13px] font-medium text-[#111111]">
              Drag and drop a file here, or browse
            </p>
            <FileUploadTrigger asChild>
              <button
                type="button"
                className="tv-btn-secondary mt-3 min-h-[34px] px-3 text-[12px]"
              >
                Browse Files
              </button>
            </FileUploadTrigger>
          </FileUploadDropzone>

          <FileUploadList className="mt-3">
            {files.map((file) => (
              <FileUploadItem
                key={`${file.name}-${file.size}`}
                value={file}
                className="flex items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2"
              >
                <FileUploadItemPreview className="h-9 w-9 rounded-lg border border-[#E5E7EB] bg-white text-[#2B2644]" />
                <FileUploadItemMetadata />
                <FileUploadItemDelete asChild>
                  <button
                    type="button"
                    aria-label="Remove selected file"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#667085] hover:bg-white hover:text-[#DC2626]"
                  >
                    <X size={14} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </FileUploadItemDelete>
              </FileUploadItem>
            ))}
          </FileUploadList>
        </FileUpload>
      </div>

      {error && (
        <p className="mt-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#DC2626]">
          {error}
        </p>
      )}
      {success && (
        <p className="mt-3 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-[12px] text-[#15803D]">
          {success}
        </p>
      )}

      <div className="mt-4">
        <button type="submit" disabled={submitting} className="tv-btn-primary">
          <Upload size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>{submitting ? "Uploading..." : "Upload Document"}</span>
        </button>
      </div>
    </form>
  );
}
