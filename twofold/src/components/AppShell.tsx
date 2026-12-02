"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { formatTime, upcomingOccurrence } from "@/lib/dates";
import { DEMO_MAYA, DEMO_THEO } from "@/lib/data/demo";
import { setDemoUser } from "@/lib/data/local";
import { Wordmark } from "./Brand";
import { Icon, type IconName } from "./Icon";
import { useHousehold, type Sync } from "./household";
import { InkMark, Sheet, useToast } from "./ui";

export const NAV: { href: string; label: string; icon: IconName; tone: string }[] = [
  { href: "/home", label: "Home", icon: "home", tone: "var(--color-ink)" },
  { href: "/brain", label: "The Brain", icon: "brain", tone: "var(--color-fern)" },
  { href: "/our-home", label: "Our Home", icon: "house", tone: "var(--color-walnut)" },
  { href: "/our-time", label: "Our Time", icon: "time", tone: "var(--color-slate)" },
  { href: "/us", label: "Us", icon: "us", tone: "var(--color-rose)" },
];

function SyncDot({ sync, pending }: { sync: Sync; pending: number }) {
  const map: Record<Sync, { color: string; text: string }> = {
    live: { color: "var(--color-fern-2)", text: "In sync" },
    saving: { color: "var(--color-ochre)", text: "Saving…" },
    offline: { color: "var(--color-ink-4)", text: pending ? `Offline · ${pending} waiting` : "Offline" },
    error: { color: "var(--color-alert)", text: "Not saved" },
  };
  const s = map[sync];
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-3" role="status" aria-live="polite" data-sync={sync}>
      <span className={`h-2 w-2 rounded-full ${sync === "saving" ? "pulse-dot" : ""}`} style={{ background: s.color }} />
      <span className={sync === "live" ? "sr-only sm:not-sr-only" : ""}>{s.text}</span>
    </span>
  );
}

function Notifications() {
  const { snap, update } = useHousehold();
  const [open, setOpen] = useState(false);
  const unread = snap.notifications.filter((n) => !n.read_at);
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label={`Notifications${unread.length ? `, ${unread.length} new` : ""}`} className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-2 hover:bg-paper-2">
        <Icon name="bell" />
        {unread.length ? <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-walnut" /> : null}
      </button>
      <Sheet
        open={open}
        onClose={() => {
          setOpen(false);
          for (const n of unread) update("notifications", n, { read_at: new Date().toISOString() });
        }}
        title="For you"
      >
        {snap.notifications.length === 0 ? (
          <p className="py-6 text-center text-ink-3">Nothing new. When your partner hands you something, it shows up here.</p>
        ) : (
          <ul className="divide-y divide-crease">
            {snap.notifications.slice(0, 20).map((n) => (
              <li key={n.id} className="flex items-start gap-3 py-3">
                <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-walnut"}`} />
                <div className="min-w-0">
                  {n.link ? (
                    <Link href={n.link} onClick={() => setOpen(false)} className="text-ink hover:underline">
                      {n.title}
                    </Link>
                  ) : (
                    <p className="text-ink">{n.title}</p>
                  )}
                  <p className="text-[12px] text-ink-3">{new Date(n.created_at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </>
  );
}

function DemoBar() {
  const { me, partner, mode } = useHousehold();
  if (mode !== "demo") return null;
  const other = partner;
  return (
    <div className="flex items-center justify-center gap-2 bg-ink px-4 py-1.5 text-[12.5px] text-paper/85">
      <span>Demo household · you&apos;re {me.display_name}</span>
      {other ? (
        <button
          className="underline underline-offset-4 decoration-paper/40 hover:text-paper"
          onClick={() => {
            setDemoUser(me.user_id === DEMO_MAYA ? DEMO_THEO : DEMO_MAYA);
            location.reload();
          }}
        >
          Switch to {other.display_name}
        </button>
      ) : null}
    </div>
  );
}

/** Reminders that come due while TwoFold is open: a quiet in-app note, plus a system notification if allowed. */
function useDueReminders() {
  const { snap, today, me } = useHousehold();
  const toast = useToast();
  useEffect(() => {
    const check = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const prefs = snap.memberPrefs;
      if (prefs && prefs.notify.reminders === false) return;
      const quiet = prefs?.quiet_start && prefs?.quiet_end && (prefs.quiet_start > prefs.quiet_end ? hhmm >= prefs.quiet_start.slice(0, 5) || hhmm < prefs.quiet_end.slice(0, 5) : hhmm >= prefs.quiet_start.slice(0, 5) && hhmm < prefs.quiet_end.slice(0, 5));
      for (const r of snap.reminders) {
        if (r.done || !r.remind_time || (r.for_user_id && r.for_user_id !== me.user_id)) continue;
        if (upcomingOccurrence(r.remind_on, r.recurrence, today) !== today) continue;
        const t = r.remind_time.slice(0, 5);
        if (t > hhmm) continue;
        const [h, m] = t.split(":").map(Number);
        if (now.getHours() * 60 + now.getMinutes() - (h * 60 + m) > 15) continue;
        const key = `twofold:fired:${r.id}:${today}`;
        try {
          if (localStorage.getItem(key)) continue;
          localStorage.setItem(key, "1");
        } catch {
          continue;
        }
        toast({ text: `${r.title} · ${formatTime(r.remind_time)}`, tone: "ok" });
        if (!quiet && typeof Notification !== "undefined" && Notification.permission === "granted") {
          try {
            new Notification(r.title, { body: `Now · ${formatTime(r.remind_time)}`, icon: "/icon", tag: r.id });
          } catch {
            /* some browsers only allow notifications from the service worker */
          }
        }
      }
    };
    check();
    const id = setInterval(check, 30_000);
    return () => clearInterval(id);
  }, [snap.reminders, snap.memberPrefs, today, me.user_id, toast]);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { me, sync, pending, snap } = useHousehold();
  useDueReminders();
  const active = useMemo(() => NAV.find((n) => pathname?.startsWith(n.href))?.href, [pathname]);

  useEffect(() => {
    for (const n of NAV) router.prefetch(n.href);
  }, [router]);

  return (
    <div className="min-h-dvh grain">
      <DemoBar />
      <div className="mx-auto flex max-w-[1240px]">
        {/* Desktop rail */}
        <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col border-r border-crease px-5 py-6 lg:flex">
          <Link href="/home" className="mb-8 block">
            <Wordmark size={24} />
          </Link>
          <p className="eyebrow mb-3 truncate">{snap.household.name}</p>
          <nav aria-label="Main" className="flex flex-col gap-0.5">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active === n.href ? "page" : undefined}
                className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-[15px] transition-colors ${active === n.href ? "bg-paper text-ink shadow-[0_1px_0_var(--color-crease)]" : "text-ink-2 hover:bg-paper/60"}`}
              >
                <span style={{ color: active === n.href ? n.tone : undefined }}>
                  <Icon name={n.icon} />
                </span>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="mt-auto flex items-center justify-between">
            <Link href="/settings" className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[14px] text-ink-2 hover:bg-paper/60">
              <InkMark member={me} size={26} />
              Settings
            </Link>
            <SyncDot sync={sync} pending={pending} />
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          {/* Phone top bar */}
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-crease/70 bg-linen/90 px-4 backdrop-blur-md lg:h-16 lg:px-8">
            <Link href="/home" className="lg:hidden" aria-label="TwoFold home">
              <Wordmark size={20} />
            </Link>
            <span className="hidden lg:block" />
            <div className="flex items-center gap-1">
              <span className="mr-1 lg:hidden">
                <SyncDot sync={sync} pending={pending} />
              </span>
              <Notifications />
              <Link href="/settings" aria-label="Settings" className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-paper-2 lg:hidden">
                <InkMark member={me} size={28} />
              </Link>
            </div>
          </header>
          <main className="px-4 pb-[calc(var(--nav-h)+var(--safe-b)+28px)] pt-5 sm:px-6 lg:px-10 lg:pb-16 lg:pt-8">{children}</main>
        </div>
      </div>

      {/* Phone tab bar: one-handed reach */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-crease bg-paper/95 pb-[var(--safe-b)] backdrop-blur-md lg:hidden">
        <ul className="mx-auto flex h-[var(--nav-h)] max-w-lg items-stretch justify-around px-1">
          {NAV.map((n) => {
            const on = active === n.href;
            return (
              <li key={n.href} className="flex-1">
                <Link href={n.href} aria-current={on ? "page" : undefined} className="flex h-full flex-col items-center justify-center gap-1 text-[11px]" style={{ color: on ? n.tone : "var(--color-ink-3)" }}>
                  <span className={`flex h-8 w-12 items-center justify-center rounded-full transition-colors ${on ? "bg-linen" : ""}`}>
                    <Icon name={n.icon} size={22} strokeWidth={on ? 1.9 : 1.6} />
                  </span>
                  <span className={on ? "font-medium" : ""}>{n.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

export function PageTitle({ eyebrow, title, children, tone }: { eyebrow?: string; title: React.ReactNode; children?: React.ReactNode; tone?: string }) {
  return (
    <div className="mb-6 settle">
      {eyebrow ? (
        <p className="eyebrow mb-1.5" style={tone ? { color: tone } : undefined}>
          {eyebrow}
        </p>
      ) : null}
      <h1 className="display text-[32px] font-normal sm:text-[40px]">{title}</h1>
      {children ? <div className="mt-2 max-w-2xl text-[15px] text-ink-2">{children}</div> : null}
    </div>
  );
}
