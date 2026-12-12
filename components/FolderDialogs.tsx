"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { FolderInput, FolderPlus, Pencil, X } from "lucide-react";
import { NativeDialog } from "@/components/ui/NativeDialog";
import { SelectDropdown } from "@/components/ui/SelectDropdown";
import type { FolderItem } from "@/components/ui/FolderCard";

interface FolderNameDialogProps {
  open: boolean;
  mode: "create" | "rename";
  initialName?: string;
  parentFolderName?: string | null;
  onClose: () => void;
  onSubmit: (name: string) => Promise<string | null>;
}

export function FolderNameDialog({
  open,
  ...props
}: FolderNameDialogProps) {
  if (!open) return null;
  return <FolderNameDialogContent {...props} />;
}

function FolderNameDialogContent({
  mode,
  initialName = "",
  parentFolderName = null,
  onClose,
  onSubmit,
}: Omit<FolderNameDialogProps, "open">) {
  const [name, setName] = useState(initialName);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Please enter a folder name.");
      return;
    }
    if (/[<>\/\\]/.test(trimmed)) {
      setError("Folder name cannot contain /, \\, <, or > characters.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const errMsg = await onSubmit(trimmed);
      if (errMsg) {
        setError(errMsg);
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  const isCreate = mode === "create";

  return (
    <NativeDialog
      open
      ariaLabelledBy="tv-folder-dialog-title"
      disableClose={submitting}
      onClose={onClose}
    >
      <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#ECEAF2] text-[#2B2644]">
              {isCreate ? (
                <FolderPlus size={18} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Pencil size={17} strokeWidth={1.75} aria-hidden="true" />
              )}
            </span>
            <div>
              <h2
                id="tv-folder-dialog-title"
                className="text-[17px] font-semibold text-[#111111]"
              >
                {isCreate ? "New Folder" : "Rename Folder"}
              </h2>
              <p className="mt-0.5 text-[12px] text-[#667085]">
                {isCreate
                  ? parentFolderName
                    ? `Create a subfolder inside "${parentFolderName}".`
                    : "Create a folder to organize your documents."
                  : "Choose a new name for this folder."}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close folder dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#667085] transition hover:bg-[#F5F5F5] hover:text-[#111111] disabled:opacity-50"
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="tv-folder-name-input"
              className="block text-[12px] font-medium text-[#111111]"
            >
              Folder name
            </label>
            <input
              ref={inputRef}
              id="tv-folder-name-input"
              type="text"
              maxLength={100}
              disabled={submitting}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Aadhar cards"
              className="tv-input mt-1.5"
            />
          </div>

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
              onClick={onClose}
              className="tv-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !name.trim()}
              className="tv-btn-primary"
            >
              {submitting
                ? isCreate
                  ? "Creating..."
                  : "Saving..."
                : isCreate
                  ? "Create Folder"
                  : "Save Name"}
            </button>
          </div>
        </form>
    </NativeDialog>
  );
}

interface MoveToFolderDialogProps {
  open: boolean;
  documentTitle?: string;
  currentFolderId?: string | null;
  folders: FolderItem[];
  onClose: () => void;
  onMove: (folderId: string | null) => Promise<string | null>;
}

export function MoveToFolderDialog({
  open,
  ...props
}: MoveToFolderDialogProps) {
  if (!open) return null;
  return <MoveToFolderDialogContent {...props} />;
}

function MoveToFolderDialogContent({
  documentTitle,
  currentFolderId = null,
  folders,
  onClose,
  onMove,
}: Omit<MoveToFolderDialogProps, "open">) {
  const [selectedFolderId, setSelectedFolderId] = useState<string>(
    currentFolderId ?? ""
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const errMsg = await onMove(selectedFolderId || null);
      if (errMsg) {
        setError(errMsg);
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <NativeDialog
      open
      ariaLabelledBy="tv-move-folder-title"
      disableClose={submitting}
      onClose={onClose}
    >
      <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#ECEAF2] text-[#2B2644]">
              <FolderInput size={18} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="tv-move-folder-title"
                className="text-[17px] font-semibold text-[#111111]"
              >
                Move to Folder
              </h2>
              {documentTitle && (
                <p className="mt-0.5 truncate text-[12px] text-[#667085]">
                  {documentTitle}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close move dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#667085] transition hover:bg-[#F5F5F5] hover:text-[#111111] disabled:opacity-50"
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="tv-move-folder-select"
              className="block text-[12px] font-medium text-[#111111]"
            >
              Destination folder
            </label>
            <SelectDropdown
              id="tv-move-folder-select"
              ariaLabel="Destination folder"
              disabled={submitting}
              value={selectedFolderId}
              options={[
                { value: "", label: "Vault Root (My Documents)" },
                ...folders.map((folder) => ({
                  value: folder.id,
                  label: folder.name,
                })),
              ]}
              onChange={setSelectedFolderId}
              className="mt-1.5 min-h-[40px] w-full"
            />
          </div>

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
              onClick={onClose}
              className="tv-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="tv-btn-primary"
            >
              {submitting ? "Moving..." : "Move Document"}
            </button>
          </div>
        </form>
    </NativeDialog>
  );
}
