"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./Icon";

/** Bottom sheet: one-handed, thumb-reachable, closes on backdrop tap or Escape. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    ref.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" className="fade-in absolute inset-0 bg-pine-ink/45" onClick={onClose} />
      <div
        ref={ref}
        tabIndex={-1}
        className="sheet-in safe-bottom absolute inset-x-0 bottom-0 mx-auto max-h-[88dvh] max-w-[520px] overflow-y-auto rounded-t-[30px] border-[1.5px] border-b-0 border-pine bg-oat px-5 pt-3 outline-none"
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-pine/20" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-[24px] leading-none">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="chip grid h-10 w-10 place-items-center rounded-full">
            <Icon name="x" size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
