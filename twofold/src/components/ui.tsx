"use client";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import type { Ink, Member } from "@/lib/data/types";
import { Icon, type IconName } from "./Icon";

/* ── Buttons ─────────────────────────────────────────────────────────────────────────────────── */

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "ink" | "fern" | "quiet" | "line" | "danger"; size?: "sm" | "md" | "lg"; icon?: IconName; busy?: boolean };

export function Button({ tone = "ink", size = "md", icon, busy, className = "", children, disabled, ...rest }: ButtonProps) {
  const tones = {
    ink: "bg-ink text-paper hover:bg-ink-2",
    fern: "bg-fern text-paper hover:bg-[#274636]",
    quiet: "bg-transparent text-ink-2 hover:bg-paper-2",
    line: "bg-paper text-ink border border-crease-2 hover:border-ink-3",
    danger: "bg-paper text-alert border border-alert/30 hover:bg-alert-wash",
  };
  const sizes = { sm: "h-9 px-3 text-[13px] rounded-md gap-1.5", md: "h-11 px-4 text-[15px] rounded-md gap-2", lg: "h-[52px] px-5 text-[16px] rounded-lg gap-2" };
  return (
    <button
      {...rest}
      disabled={disabled || busy}
      className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap font-medium transition-colors duration-150 disabled:opacity-50 disabled:pointer-events-none select-none ${tones[tone]} ${sizes[size]} ${className}`}
    >
      {busy ? <span className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin" aria-hidden /> : icon ? <Icon name={icon} size={size === "sm" ? 16 : 18} /> : null}
      {children}
    </button>
  );
}

export function IconButton({ icon, label, className = "", ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string }) {
  return (
    <button {...rest} aria-label={label} title={label} className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-2 hover:bg-paper-2 active:bg-crease/60 transition-colors ${className}`}>
      <Icon name={icon} />
    </button>
  );
}

/* ── Partner ink ─────────────────────────────────────────────────────────────────────────────── */

export const INK: Record<Ink, { fg: string; wash: string }> = {
  fern: { fg: "var(--color-fern)", wash: "var(--color-fern-wash)" },
  walnut: { fg: "var(--color-walnut)", wash: "var(--color-walnut-wash)" },
  slate: { fg: "var(--color-slate)", wash: "var(--color-slate-wash)" },
  rose: { fg: "var(--color-rose)", wash: "var(--color-rose-wash)" },
};

/** A partner's initial in their ink. With no member it's "both of us": the two halves of the mark. */
export function InkMark({ member, size = 22, className = "" }: { member: Member | null | undefined; size?: number; className?: string }) {
  if (!member) {
    return (
      <span title="Shared" aria-label="Shared" className={`inline-flex shrink-0 ${className}`} style={{ width: size, height: size }}>
        <svg viewBox="0 0 22 22" width={size} height={size} aria-hidden>
          <circle cx="11" cy="11" r="10" fill="none" stroke="var(--color-crease-2)" strokeDasharray="2.4 2.2" />
        </svg>
      </span>
    );
  }
  const ink = INK[member.ink] ?? INK.fern;
  return (
    <span
      title={member.display_name}
      aria-label={member.display_name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-medium ${className}`}
      style={{ width: size, height: size, background: ink.wash, color: ink.fg, fontSize: size * 0.48, fontFamily: "var(--font-serif)" }}
    >
      {member.display_name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/* ── Sheet (bottom sheet on phones, centered panel on larger screens) ───────────────────────── */

export function Sheet({ open, onClose, title, children, footer, wide = false }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && ref.current) {
        const f = ref.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const t = setTimeout(() => ref.current?.querySelector<HTMLElement>("[data-autofocus], input, textarea, select, button")?.focus(), 40);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      clearTimeout(t);
      document.body.style.overflow = "";
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <button aria-label="Close" className="absolute inset-0 bg-ink/30 fadein" onClick={onClose} tabIndex={-1} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        className={`relative w-full ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"} max-h-[92dvh] flex flex-col bg-paper rounded-t-[var(--radius-xl)] sm:rounded-[var(--radius-xl)] shadow-[var(--shadow-sheet)] rise sm:unfold`}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-crease-2 sm:hidden" aria-hidden />
        <div className="flex items-center justify-between gap-3 px-5 pt-3 pb-2">
          <h2 id={id} className="display text-[22px] font-medium">
            {title}
          </h2>
          <IconButton icon="x" label="Close" onClick={onClose} className="-mr-2" />
        </div>
        <div className="overflow-y-auto px-5 pb-4 flex-1">{children}</div>
        {footer ? <div className="border-t border-crease px-5 py-3 pb-[calc(0.75rem+var(--safe-b))] bg-paper rounded-b-none sm:rounded-b-[var(--radius-xl)]">{footer}</div> : <div className="pb-[var(--safe-b)]" />}
      </div>
    </div>
  );
}

/* ── Toasts with Undo ────────────────────────────────────────────────────────────────────────── */

type Toast = { id: number; text: string; tone: "ok" | "error"; action?: { label: string; run: () => void } };
const ToastCtx = createContext<(t: Omit<Toast, "id">) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((all) => [...all.slice(-2), { ...t, id }]);
    setTimeout(() => setToasts((all) => all.filter((x) => x.id !== id)), t.action ? 6500 : 3800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--nav-h)+var(--safe-b)+12px)] lg:bottom-6 z-[60] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div key={t.id} role={t.tone === "error" ? "alert" : "status"} className={`pointer-events-auto settle flex max-w-md items-center gap-3 rounded-md px-4 py-3 text-[14px] shadow-[var(--shadow-lift)] ${t.tone === "error" ? "bg-alert text-paper" : "bg-ink text-paper"}`}>
            <span>{t.text}</span>
            {t.action ? (
              <button
                className="ml-1 shrink-0 font-medium underline underline-offset-4 decoration-paper/40 hover:decoration-paper"
                onClick={() => {
                  t.action!.run();
                  setToasts((all) => all.filter((x) => x.id !== t.id));
                }}
              >
                {t.action.label}
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  return useContext(ToastCtx);
}

/* ── Form bits ───────────────────────────────────────────────────────────────────────────────── */

export function Label({ children, htmlFor, hint }: { children: React.ReactNode; htmlFor?: string; hint?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px] font-medium text-ink-2">
      <span>{children}</span>
      {hint ? <span className="font-normal text-ink-4">{hint}</span> : null}
    </label>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`h-9 rounded-full px-3.5 text-[13px] transition-colors ${value === o.value ? "bg-ink text-paper" : "bg-paper-2 text-ink-2 hover:bg-crease/60"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <label htmlFor={id} className="text-[15px] text-ink">
          {label}
        </label>
        {description ? <p className="text-[13px] text-ink-3 mt-0.5">{description}</p> : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? "bg-fern" : "bg-crease-2"}`}
      >
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-paper shadow transition-all ${checked ? "left-6" : "left-1"}`} />
      </button>
    </div>
  );
}

export function Check({ done, onToggle, label, ink = "var(--color-fern)" }: { done: boolean; onToggle: () => void; label: string; ink?: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      onClick={onToggle}
      className="group -m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
    >
      <span
        className="flex h-[22px] w-[22px] items-center justify-center rounded-[7px] border-[1.5px] transition-colors"
        style={{ borderColor: done ? ink : "var(--color-crease-2)", background: done ? ink : "transparent" }}
      >
        {done ? (
          <svg viewBox="0 0 24 24" width="15" height="15" className="tick" fill="none" stroke="var(--color-paper)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 12.5 10 17.5 19 7" />
          </svg>
        ) : null}
      </span>
    </button>
  );
}

export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="px-2 py-8 text-center">
      <Folded className="mx-auto mb-4" />
      <p className="display text-[19px] text-ink">{title}</p>
      {children ? <p className="mx-auto mt-1.5 max-w-xs text-[14px] text-ink-3">{children}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/** A small folded note, drawn for empty states. */
export function Folded({ className = "" }: { className?: string }) {
  return (
    <svg width="56" height="44" viewBox="0 0 56 44" className={className} aria-hidden>
      <path d="M6 6h26v32H6z" fill="var(--color-paper)" stroke="var(--color-crease-2)" />
      <path d="M32 6l18 4v32l-18-4z" fill="var(--color-paper-2)" stroke="var(--color-crease-2)" />
      <path d="M11 15h15M11 21h12M11 27h14" stroke="var(--color-crease-2)" strokeLinecap="round" />
      <path d="M37 17l8 1.8M37 23l6 1.4" stroke="var(--color-fern-2)" strokeLinecap="round" opacity=".7" />
    </svg>
  );
}

export function Pill({ children, tone = "plain", className = "" }: { children: React.ReactNode; tone?: "plain" | "fern" | "walnut" | "slate" | "rose" | "ochre" | "alert"; className?: string }) {
  const tones = {
    plain: "bg-paper-2 text-ink-2",
    fern: "bg-fern-wash text-fern",
    walnut: "bg-walnut-wash text-walnut",
    slate: "bg-slate-wash text-slate",
    rose: "bg-rose-wash text-rose",
    ochre: "bg-ochre-wash text-ochre",
    alert: "bg-alert-wash text-alert",
  };
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] leading-5 ${tones[tone]} ${className}`}>{children}</span>;
}
