"use client";

import { useEffect, useState } from "react";
import { cn } from "cn";
import { Check, Trash2, X } from "lucide-react";

interface DeleteButtonProps {
  onConfirm: () => void | Promise<void>;
  onCancel?: () => void;
  label?: string;
  ariaLabel?: string;
  disabled?: boolean;
  loading?: boolean;
  inlineConfirm?: boolean;
  variant?: "default" | "compact" | "menu";
  className?: string;
}

/**
 * Interactive DeleteButton adapted to the TrustVault design system
 * (accessible local implementation substituting swamimalode07/rare-ui/delete-button).
 * Supports single-click trigger (for modal confirmation) or inline two-step
 * confirm/cancel with Escape key support.
 */
export function DeleteButton({
  onConfirm,
  onCancel,
  label = "Delete",
  ariaLabel = "Delete item",
  disabled = false,
  loading = false,
  inlineConfirm = false,
  variant = "default",
  className,
}: DeleteButtonProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!confirmOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setConfirmOpen(false);
        onCancel?.();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [confirmOpen, onCancel]);

  if (inlineConfirm && confirmOpen) {
    return (
      <div
        role="group"
        aria-label="Confirm deletion"
        className={cn(
          "inline-flex items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-1 transition-all duration-150",
          className
        )}
      >
        <button
          type="button"
          disabled={disabled || loading}
          onClick={() => {
            setConfirmOpen(false);
            void onConfirm();
          }}
          aria-label="Confirm delete"
          className="inline-flex h-7 items-center gap-1 rounded-md bg-[#DC2626] px-2.5 text-xs font-semibold text-white transition hover:bg-[#B91C1C] disabled:opacity-50"
        >
          <Check size={13} strokeWidth={2} aria-hidden="true" />
          <span>{loading ? "Deleting..." : "Confirm"}</span>
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => {
            setConfirmOpen(false);
            onCancel?.();
          }}
          aria-label="Cancel delete"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#667085] transition hover:bg-white hover:text-[#111111]"
        >
          <X size={13} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled || loading}
      aria-label={ariaLabel}
      onClick={() => {
        if (inlineConfirm) {
          setConfirmOpen(true);
        } else {
          void onConfirm();
        }
      }}
      className={cn(
        "group inline-flex items-center justify-center gap-2 rounded-lg border border-[#FECACA] bg-white font-medium text-[#DC2626] transition-colors duration-150 hover:border-[#DC2626] hover:bg-[#FEF2F2] disabled:cursor-not-allowed disabled:opacity-50",
        variant === "compact" ? "h-8 w-8 p-0" : "min-h-[36px] px-3 py-1.5 text-xs",
        className
      )}
    >
      <Trash2
        size={14}
        strokeWidth={1.75}
        aria-hidden="true"
        className="shrink-0 transition-transform duration-150 group-hover:-translate-y-0.5"
      />
      {variant !== "compact" && (
        <span>{loading ? "Deleting..." : label}</span>
      )}
    </button>
  );
}
