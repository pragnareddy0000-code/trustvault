"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "cn";

const DialogPortalContext = createContext<HTMLElement | null>(null);

export function useDialogPortalContainer(): HTMLElement | undefined {
  return useContext(DialogPortalContext) ?? undefined;
}

export function NativeDialog({
  open,
  ariaLabelledBy,
  variant = "modal",
  disableClose = false,
  className,
  panelClassName,
  onClose,
  children,
}: {
  open: boolean;
  ariaLabelledBy: string;
  variant?: "modal" | "drawer";
  disableClose?: boolean;
  className?: string;
  panelClassName?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [portalEl, setPortalEl] = useState<HTMLElement | null>(null);

  const setRefs = useCallback((el: HTMLDialogElement | null) => {
    dialogRef.current = el;
    setPortalEl(el);
  }, []);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open) {
      if (!el.open && typeof el.showModal === "function") {
        el.showModal();
      }
    } else if (el.open && typeof el.close === "function") {
      el.close();
    }
  }, [open]);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el || !open) return;

    function handleBackdropMouseDown(e: MouseEvent) {
      if (e.target === el && !disableClose) {
        onClose();
      }
    }

    el.addEventListener("mousedown", handleBackdropMouseDown);
    return () => {
      el.removeEventListener("mousedown", handleBackdropMouseDown);
    };
  }, [open, disableClose, onClose]);

  if (!open) return null;

  const isDrawer = variant === "drawer";

  return (
    <dialog
      ref={setRefs}
      aria-labelledby={ariaLabelledBy}
      onCancel={(e) => {
        e.preventDefault();
        if (!disableClose) {
          onClose();
        }
      }}
      className={cn(
        isDrawer
          ? "fixed inset-0 m-0 ml-auto h-dvh max-h-dvh w-full max-w-md border-0 bg-transparent p-0 text-[#111111] shadow-2xl backdrop:bg-black/35 backdrop:backdrop-blur-[1px]"
          : "m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-white p-0 text-[#111111] shadow-xl backdrop:bg-black/40 backdrop:backdrop-blur-[1px]",
        className
      )}
    >
      <DialogPortalContext.Provider value={portalEl}>
        <div
          className={cn(
            isDrawer
              ? "flex h-full w-full flex-col justify-between border-l border-[#E5E7EB] bg-white p-6"
              : "p-6",
            panelClassName
          )}
        >
          {children}
        </div>
      </DialogPortalContext.Provider>
    </dialog>
  );
}
