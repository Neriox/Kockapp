"use client";

import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  titleId: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  variant?: "center" | "sheet";
  maxWidthClass?: string;
  closeOnBackdrop?: boolean;
}

export function ModalDialog({
  open,
  onClose,
  titleId,
  title,
  subtitle,
  children,
  footer,
  variant = "center",
  maxWidthClass = "max-w-lg",
  closeOnBackdrop = true,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Safari fallback für light-dismiss bei <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !closeOnBackdrop) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, [closeOnBackdrop]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      closedby={closeOnBackdrop ? "any" : "closerequest"}
      onClose={(e) => {
        e.currentTarget.returnValue = "";
        onClose();
      }}
      className={cn(
        "m-auto w-[calc(100%-1.5rem)] bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-warm)] shadow-2xl p-0 open:flex open:flex-col max-h-[88dvh]",
        variant === "sheet"
          ? "mt-auto mb-0 md:my-auto rounded-t-3xl md:rounded-3xl w-full md:w-[calc(100%-2rem)]"
          : "rounded-3xl",
        maxWidthClass
      )}
    >
      <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[var(--border-warm)] shrink-0">
        <div>
          <h1
            id={titleId}
            className="font-editorial text-xl font-semibold text-[var(--ink-primary)] leading-tight"
          >
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm text-[var(--ink-secondary)] mt-0.5">{subtitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Dialog schließen"
          className="min-w-[44px] min-h-[44px] -mr-2 -my-1 rounded-xl flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <div className="overflow-y-auto px-5 py-4 flex-1">{children}</div>

      {footer && (
        <div className="px-5 py-4 border-t border-[var(--border-warm)] bg-[var(--bg-canvas)]/70 shrink-0">
          {footer}
        </div>
      )}
    </dialog>
  );
}
