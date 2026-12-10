"use client";

import { useRef, useState, type FormEvent } from "react";
import { useBroadcastLiveEvent } from "@/components/RealtimeProvider";

interface UploadFormProps {
  onUploaded?: () => void;
}

const ACCEPTED_TYPES =
  ".pdf,.png,.jpg,.jpeg,.ppt,.pptx,.xls,.xlsx,.doc,.docx,.txt,.csv,.json,.md,.markdown,.zip";

export function UploadForm({ onUploaded }: UploadFormProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const broadcast = useBroadcastLiveEvent();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!file) {
      setError("Please select a file to upload.");
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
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
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-slate-800 bg-slate-900/70 p-5"
    >
      <h2 className="text-base font-semibold text-white">
        Upload private document
      </h2>
      <p className="mt-1 text-xs text-slate-400">
        Max 4 MB. Allowed: PDF, PNG, JPEG, PPT/PPTX, XLS/XLSX, DOC/DOCX, TXT,
        CSV, JSON, MD, ZIP. Private by default.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="doc-title"
            className="block text-xs font-medium text-slate-300"
          >
            Document title (optional)
          </label>
          <input
            id="doc-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Q4 Security Review"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="doc-file"
            className="block text-xs font-medium text-slate-300"
          >
            File
          </label>
          <input
            ref={fileInputRef}
            id="doc-file"
            type="file"
            accept={ACCEPTED_TYPES}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="mt-1 block w-full text-sm text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-slate-700"
          />
        </div>
      </div>

      {error && (
        <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </p>
      )}
      {success && (
        <p className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          {success}
        </p>
      )}

      <div className="mt-4">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
        >
          {submitting ? "Uploading..." : "Upload Document"}
        </button>
      </div>
    </form>
  );
}
