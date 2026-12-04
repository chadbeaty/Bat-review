"use client";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Ink, Member } from "@/lib/data/types";
import { Icon, type IconName } from "./Icon";

/* ── Buttons ─────────────────────────────────────────────────────────────────────────────────── */

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "ink" | "fern" | "quiet" | "line" | "danger"; size?: "sm" | "md" | "lg"; icon?: IconName; busy?: boolean };

export function Button({ tone = "ink", size = "md", icon, busy, className = "", children, disabled, ...rest }: ButtonProps) {
  const tones = {
    ink: "bg-ink text-paper hover:bg-ink-2",
    fern: "bg-fern text-paper hover:bg-[#335241]",
    quiet: "bg-transparent text-ink-2 hover:bg-paper-2",
    line: "bg-paper text-ink border border-crease-2 hover:border-ink-4",
    danger: "bg-paper text-alert border border-alert/30 hover:bg-alert-wash",
  };
  const sizes = { sm: "h-10 px-4 text-[14px] gap-1.5", md: "h-12 px-5 text-[15.5px] gap-2", lg: "h-14 px-6 text-[16.5px] gap-2" };
  return (
    <button
      {...rest}
      disabled={disabled || busy}
      className={`press inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full font-semibold transition-colors duration-150 disabled:opacity-45 disabled:pointer-events-none select-none ${tones[tone]} ${sizes[size]} ${className}`}
    >
      {busy ? <span className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin" aria-hidden /> : icon ? <Icon name={icon} size={size === "sm" ? 17 : 19} strokeWidth={2} /> : null}
      {children}
    </button>
  );
}

export function IconButton({ icon, label, className = "", ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string }) {
  return (
    <button {...rest} aria-label={label} title={label} className={`press inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-2 hover:bg-paper-2 active:bg-crease/60 ${className}`}>
      <Icon name={icon} size={21} />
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
          <circle cx="11" cy="11" r="10" fill="var(--color-paper-2)" stroke="var(--color-crease-2)" />
          <circle cx="8.6" cy="11" r="3.2" fill="none" stroke="var(--color-ink-4)" strokeWidth="1.2" />
          <circle cx="13.4" cy="11" r="3.2" fill="none" stroke="var(--color-ink-4)" strokeWidth="1.2" />
        </svg>
      </span>
    );
  }
  const ink = INK[member.ink] ?? INK.fern;
  return (
    <span
      title={member.display_name}
      aria-label={member.display_name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${className}`}
      style={{ width: size, height: size, background: ink.wash, color: ink.fg, fontSize: size * 0.44 }}
    >
      {member.display_name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Both partners, overlapping: the household at a glance. */
export function PairMark({ a, b, size = 32 }: { a: Member | null | undefined; b: Member | null | undefined; size?: number }) {
  return (
    <span className="inline-flex items-center" aria-label={[a?.display_name, b?.display_name].filter(Boolean).join(" and ")}>
      <InkMark member={a} size={size} className="ring-2 ring-linen" />
      {b ? <InkMark member={b} size={size} className="-ml-2.5 ring-2 ring-linen" /> : null}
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
  if (!open || typeof document === "undefined") return null;
  // Rendered at the top of the page, so a sheet opened from inside the header (or anything else that boxes in
  // "fixed" positioning) still covers the whole screen.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <button aria-label="Close" className="absolute inset-0 bg-ink/30 fadein" onClick={onClose} tabIndex={-1} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        className={`relative w-full ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"} max-h-[92dvh] flex flex-col bg-paper rounded-t-[var(--radius-xl)] sm:rounded-[var(--radius-xl)] shadow-[var(--shadow-sheet)] rise sm:unfold`}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-11 rounded-full bg-crease-2 sm:hidden" aria-hidden />
        <div className="flex items-center justify-between gap-3 px-5 pt-3 pb-3">
          <h2 id={id} className="text-[20px] font-bold tracking-[-0.01em]">
            {title}
          </h2>
          <IconButton icon="x" label="Close" onClick={onClose} className="-mr-2" />
        </div>
        <div className="overflow-y-auto px-5 pb-4 flex-1">{children}</div>
        {footer ? <div className="px-5 pt-3 pb-[calc(1rem+var(--safe-b))] bg-paper rounded-b-none sm:rounded-b-[var(--radius-xl)]">{footer}</div> : <div className="pb-[var(--safe-b)]" />}
      </div>
    </div>,
    document.body,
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
          <div key={t.id} role={t.tone === "error" ? "alert" : "status"} className={`pointer-events-auto settle flex max-w-md items-center gap-2.5 rounded-full py-2.5 pl-3 pr-5 text-[14.5px] shadow-[var(--shadow-lift)] ${t.tone === "error" ? "bg-alert text-paper" : "bg-ink text-paper"}`}>
            <span className={`pop grid h-6 w-6 shrink-0 place-items-center rounded-full ${t.tone === "error" ? "bg-paper/20" : "bg-fern"}`} aria-hidden>
              <Icon name={t.tone === "error" ? "alert" : "check"} size={14} strokeWidth={2.4} />
            </span>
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
    <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline justify-between gap-2 text-[14px] font-semibold text-ink-2">
      <span>{children}</span>
      {hint ? <span className="font-normal text-ink-4">{hint}</span> : null}
    </label>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label, full = false }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string; full?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className={`${full ? "flex w-full" : "inline-flex"} gap-1 rounded-full bg-paper-2 p-1`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`press h-10 rounded-full text-[14.5px] font-semibold transition-all ${full ? "min-w-0 flex-1 truncate px-2" : "shrink-0 whitespace-nowrap px-4"} ${value === o.value ? "bg-paper text-ink shadow-[0_1px_3px_rgba(60,45,25,0.14)]" : "text-ink-3 hover:text-ink-2"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Small round filter chips, for "who" filters. */
export function Chips<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: React.ReactNode }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`press inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-[14px] font-medium ${value === o.value ? "border-ink bg-ink text-paper" : "border-crease-2 bg-paper text-ink-2 hover:border-ink-4"}`}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
  Category tabs that fit any phone: round pills in one row that scrolls sideways. The active one is always scrolled
  into view, and a soft fade on the right edge shows there's more until you reach the end.
*/
export function ScrollTabs<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[]; label: string }) {
  const row = useRef<HTMLDivElement>(null);
  const [atEnd, setAtEnd] = useState(false);
  const measure = useCallback(() => {
    const el = row.current;
    if (el) setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }, []);
  useEffect(() => {
    const el = row.current;
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (el && on) {
      const left = on.offsetLeft - 16;
      const right = on.offsetLeft + on.offsetWidth + 32 - el.clientWidth;
      if (el.scrollLeft > left) el.scrollTo({ left, behavior: "smooth" });
      else if (el.scrollLeft < right) el.scrollTo({ left: right, behavior: "smooth" });
    }
    const id = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(id);
  }, [value, measure]);
  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);
  return (
    <div ref={row} onScroll={measure} className={`no-scrollbar scroll-fade -mx-4 overflow-x-auto px-4 ${atEnd ? "at-end" : ""}`}>
      <div role="tablist" aria-label={label} className="flex min-w-max gap-2 py-0.5">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onChange(o.value)}
              className={`press inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[15px] font-semibold transition-colors ${on ? "bg-ink text-paper" : "border border-crease-2 bg-paper text-ink-2 hover:border-ink-4"}`}
            >
              {o.label}
              {o.count ? <span className={`tabular text-[13px] font-semibold ${on ? "text-paper/70" : "text-ink-4"}`}>{o.count}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The one card: paper resting on the cream. */
export function Card({ children, className = "", as: Tag = "section", ...rest }: React.HTMLAttributes<HTMLElement> & { as?: "section" | "div" | "article" | "li" }) {
  return (
    <Tag {...rest} className={`card px-4 py-4 sm:px-5 ${className}`}>
      {children}
    </Tag>
  );
}

/** Loading: soft placeholder lines in the shape of what's coming, never a bare spinner on a blank screen. */
export function Skeleton({ lines = 3, className = "" }: { lines?: number; className?: string }) {
  return (
    <div className={`card space-y-3 px-4 py-4 ${className}`} aria-busy="true" aria-label="Loading">
      <div className="skeleton h-4 w-2/5" />
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="skeleton h-7 w-7 rounded-full" />
          <div className="skeleton h-3.5 flex-1" style={{ maxWidth: `${85 - i * 12}%` }} />
        </div>
      ))}
    </div>
  );
}

/** "More options": details stay folded away until someone wants them. */
export function More({ children, label = "More options", open: initial = false }: { children: React.ReactNode; label?: string; open?: boolean }) {
  const [open, setOpen] = useState(initial);
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="press inline-flex h-10 items-center gap-1.5 rounded-full px-1 text-[14.5px] font-semibold text-fern">
        <Icon name={open ? "down" : "chevron"} size={17} strokeWidth={2} /> {open ? "Fewer options" : label}
      </button>
      {open ? <div className="settle mt-3 space-y-5">{children}</div> : null}
    </div>
  );
}

/** A section title with an optional link or action on the right. */
export function SectionTitle({ children, action, id }: { children: React.ReactNode; action?: React.ReactNode; id?: string }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 id={id} className="t-section text-ink">
        {children}
      </h2>
      {action}
    </div>
  );
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <label htmlFor={id} className="text-[16px] font-medium text-ink">
          {label}
        </label>
        {description ? <p className="text-[13.5px] text-ink-3 mt-0.5">{description}</p> : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-8 w-[52px] shrink-0 rounded-full transition-colors ${checked ? "bg-fern" : "bg-crease-2"}`}
      >
        <span className={`absolute top-1 h-6 w-6 rounded-full bg-paper shadow transition-all duration-200 ${checked ? "left-[24px]" : "left-1"}`} />
      </button>
    </div>
  );
}

export function Check({ done, onToggle, label, ink = "var(--color-fern)", size = 28 }: { done: boolean; onToggle: () => void; label: string; ink?: string; size?: number }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      onClick={onToggle}
      className="press group -m-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
    >
      <span
        className={`flex items-center justify-center rounded-full border-2 transition-colors duration-200 ${done ? "pop" : "group-hover:border-ink-4"}`}
        style={{ width: size, height: size, borderColor: done ? ink : `color-mix(in srgb, ${ink} 38%, var(--color-crease-2))`, background: done ? ink : "var(--color-paper)" }}
      >
        {done ? (
          <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58} className="tick" fill="none" stroke="var(--color-paper)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 12.5 10 17.5 19 7" />
          </svg>
        ) : null}
      </span>
    </button>
  );
}

export function Empty({ title, children, action, art }: { title: string; children?: React.ReactNode; action?: React.ReactNode; art?: React.ReactNode }) {
  return (
    <div className="settle px-2 py-10 text-center">
      {art ?? <Folded className="mx-auto mb-4" />}
      <p className="text-[18px] font-bold text-ink">{title}</p>
      {children ? <p className="mx-auto mt-1 max-w-[17rem] text-[15px] text-ink-3">{children}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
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
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold leading-5 ${tones[tone]} ${className}`}>{children}</span>;
}

/** A password field with a Show / Hide button inside it, so typos on a phone keyboard can be checked. */
export function PasswordInput({ className = "", ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={shown ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={`field pr-[76px] ${className}`} />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        aria-label={shown ? "Hide password" : "Show password"}
        aria-pressed={shown}
        className="press absolute top-1/2 right-1.5 h-9 -translate-y-1/2 rounded-full px-3 text-[14px] font-semibold text-fern hover:bg-fern-wash"
      >
        {shown ? "Hide" : "Show"}
      </button>
    </div>
  );
}
