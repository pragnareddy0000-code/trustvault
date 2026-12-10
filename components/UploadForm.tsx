"use client";

import { useRef, useState, type DragEvent, type FormEvent } from "react";
import { FileText, Upload, X } from "lucide-react";
import { useBroadcastLiveEvent } from "@/components/RealtimeProvider";

interface UploadFormProps {
  onUploaded?: () => void;
}

const ACCEPTED_TYPES =
  ".pdf,.png,.jpg,.jpeg,.ppt,.pptx,.xls,.xlsx,.doc,.docx,.txt,.csv,.json,.md,.markdown,.zip";

const MAX_BYTES = 4 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadForm({ onUploaded }: UploadFormProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const broadcast = useBroadcastLiveEvent();

  function selectFile(nextFile: File | null) {
    setError(null);
    setSuccess(null);
    if (!nextFile) {
      setFile(null);
      return;
    }
    if (nextFile.size > MAX_BYTES) {
      setFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      setError("File exceeds the 4 MB maximum upload size.");
      return;
    }
    setFile(nextFile);
  }

  function handleDragEnter(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDragging(true);
  }

  function handleDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "copy";
    if (!isDragging) setIsDragging(true);
  }

  function handleDragLeave(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (submitting) return;

    const droppedFiles = e.dataTransfer?.files;
    if (!droppedFiles || droppedFiles.length === 0) return;
    if (droppedFiles.length > 1) {
      setError("Please drop one file at a time.");
      return;
    }
    selectFile(droppedFiles[0]);
  }

  function clearFile() {
    setFile(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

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
      setFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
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
    <form onSubmit={handleSubmit} className="dash-panel p-5">
      <h2 className="text-base font-semibold text-[var(--text-primary)]">
        Upload private document
      </h2>
      <p className="mt-1 text-xs text-[var(--text-secondary)]">
        Max 4 MB. Allowed: PDF, PNG, JPEG, PPT/PPTX, XLS/XLSX, DOC/DOCX, TXT,
        CSV, JSON, MD, ZIP. Private by default.
      </p>

      <div className="mt-4 space-y-4">
        <div>
          <label
            htmlFor="doc-title"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Document title (optional)
          </label>
          <input
            id="doc-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Q4 Security Review"
            className="dash-input mt-1 max-w-md"
          />
        </div>

        <div>
          <label
            htmlFor="doc-file"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            File
          </label>
          <input
            ref={fileInputRef}
            id="doc-file"
            type="file"
            accept={ACCEPTED_TYPES}
            onChange={(e) => selectFile(e.target.files?.[0] ?? null)}
            className="sr-only"
          />

          <div
            role="button"
            tabIndex={0}
            aria-label="Drop a file here or browse from your device"
            onClick={() => {
              if (!submitting) fileInputRef.current?.click();
            }}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !submitting) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`mt-1 flex cursor-pointer flex-col items-center justify-center rounded-[12px] border border-dashed px-4 py-6 text-center transition ${
              isDragging
                ? "border-[var(--accent-teal)] bg-[var(--accent-teal-dim)] shadow-[0_0_20px_rgba(62,230,195,0.16)]"
                : "border-[var(--border-strong)] bg-[var(--bg-panel-elevated)]/60 hover:border-[var(--accent-teal)]/50 hover:bg-[var(--bg-panel-elevated)]"
            }`}
          >
            <Upload
              size={20}
              strokeWidth={1.75}
              aria-hidden="true"
              className={
                isDragging
                  ? "text-[var(--accent-teal)]"
                  : "text-[var(--text-secondary)]"
              }
            />
            <p className="mt-2 text-xs font-medium text-[var(--text-primary)]">
              {isDragging
                ? "Drop file to attach"
                : "Drag and drop a file here, or click to browse"}
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              Single file up to 4 MB
            </p>
          </div>

          {file && (
            <div className="mt-2.5 flex items-center justify-between gap-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-panel-elevated)] px-3 py-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <FileText
                  size={15}
                  strokeWidth={1.75}
                  aria-hidden="true"
                  className="shrink-0 text-[var(--accent-teal)]"
                />
                <span
                  className="truncate font-medium text-[var(--text-primary)]"
                  title={file.name}
                >
                  {file.name}
                </span>
                <span className="tabular-nums shrink-0 text-[var(--text-secondary)]">
                  ({formatBytes(file.size)})
                </span>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={clearFile}
                aria-label="Remove selected file"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-panel)] hover:text-[var(--accent-red)]"
              >
                <X size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      {error && (
        <p className="mt-3 rounded-[10px] border border-[var(--accent-red)]/40 bg-[var(--accent-red)]/10 px-3 py-2 text-xs text-[var(--accent-red)]">
          {error}
        </p>
      )}
      {success && (
        <p className="mt-3 rounded-[10px] border border-[var(--accent-teal)]/40 bg-[var(--accent-teal-dim)] px-3 py-2 text-xs text-[var(--accent-teal)]">
          {success}
        </p>
      )}

      <div className="mt-4">
        <button
          type="submit"
          disabled={submitting}
          className="dash-pill-teal text-xs"
        >
          <Upload size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>{submitting ? "Uploading..." : "Upload Document"}</span>
        </button>
      </div>
    </form>
  );
}
