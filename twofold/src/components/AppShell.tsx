"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { formatTime, upcomingOccurrence } from "@/lib/dates";
import { DEMO_MAYA, DEMO_THEO } from "@/lib/data/demo";
import { setDemoUser } from "@/lib/data/local";
import { Mark, Wordmark } from "./Brand";
import { Doodle, type DoodleName } from "./Doodle";
import { Icon, type IconName } from "./Icon";
import { useHousehold, type Sync } from "./household";
import { PairMark, Sheet, useToast } from "./ui";

/* The places, in everyday words. Ask sits in the middle, within reach of either thumb. Kids appears once there are kids. */
type NavItem = { href: string; label: string; icon: IconName; center?: boolean };
export const NAV: NavItem[] = [
  { href: "/home", label: "Today", icon: "sun" },
  { href: "/our-time", label: "Calendar", icon: "calendar" },
  { href: "/brain", label: "Ask", icon: "spark", center: true },
  { href: "/kids", label: "Kids", icon: "kids" },
  { href: "/our-home", label: "Lists", icon: "checklist" },
  { href: "/us", label: "Us", icon: "heart" },
];
export function navFor(hasKids: boolean): NavItem[] {
  return hasKids ? NAV : NAV.filter((n) => n.href !== "/kids");
}

/* Each place is its own colour of paper on the fridge door (see globals.css › Rooms). */
export type Room = "today" | "calendar" | "kids" | "lists" | "us" | "ask";
const ROOMS: [string, Room][] = [
  ["/home", "today"],
  ["/our-time", "calendar"],
  ["/kids", "kids"],
  ["/our-home", "lists"],
  ["/us", "us"],
];
export function roomFor(path: string | null | undefined): Room {
  return ROOMS.find(([href]) => path?.startsWith(href))?.[1] ?? "ask";
}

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
      <span className={sync === "live" ? "sr-only" : ""}>{s.text}</span>
    </span>
  );
}

function Notifications() {
  const { snap, update } = useHousehold();
  const [open, setOpen] = useState(false);
  const unread = snap.notifications.filter((n) => !n.read_at);
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label={`Notifications${unread.length ? `, ${unread.length} new` : ""}`} className="press relative inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-2 hover:bg-paper-2">
        <Icon name="bell" size={22} />
        {unread.length ? <span className="pop absolute right-2 top-2 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-fern px-1 text-[11px] font-bold text-paper ring-2 ring-linen">{unread.length}</span> : null}
      </button>
      <Sheet
        open={open}
        onClose={() => {
          setOpen(false);
          for (const n of unread) update("notifications", n, { read_at: new Date().toISOString() });
        }}
        title="Notifications"
      >
        {snap.notifications.length === 0 ? (
          <p className="py-8 text-center text-[15px] text-ink-3">You&apos;re all caught up.</p>
        ) : (
          <ul className="divide-y divide-crease">
            {snap.notifications.slice(0, 20).map((n) => (
              <li key={n.id} className="flex items-start gap-3 py-3">
                <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-fern"}`} />
                <div className="min-w-0">
                  {n.link ? (
                    <Link href={n.link} onClick={() => setOpen(false)} className="text-[15.5px] text-ink hover:underline">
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
    <div className="flex items-center justify-center gap-2 bg-ink px-4 py-1.5 text-[13px] text-paper/85">
      <span>Demo · you&apos;re {me.display_name}</span>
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
  const { me, partner, sync, pending, snap } = useHousehold();
  useDueReminders();
  const hasKids = snap.people.some((p) => p.kind === "child" && !p.deleted_at);
  const nav = useMemo(() => navFor(hasKids), [hasKids]);
  const active = useMemo(() => nav.find((n) => pathname?.startsWith(n.href))?.href, [pathname, nav]);
  // Ask stays dead centre however many tabs sit either side: each side shares the same width.
  const centerAt = nav.findIndex((n) => n.center);
  const leftCount = centerAt;
  const rightCount = nav.length - centerAt - 1;

  useEffect(() => {
    for (const n of nav) router.prefetch(n.href);
  }, [router, nav]);

  return (
    <div className="min-h-dvh">
      <DemoBar />
      <div className="mx-auto flex max-w-[1200px]">
        {/* Desktop rail */}
        <aside className="sticky top-0 hidden h-dvh w-[240px] shrink-0 flex-col px-5 py-7 lg:flex">
          <Link href="/home" className="mb-10 block px-3">
            <Wordmark size={24} />
          </Link>
          <nav aria-label="Main" className="flex flex-col gap-1">
            {nav.map((n) => {
              const on = active === n.href;
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={on ? "page" : undefined}
                  className={`room-${roomFor(n.href)} press flex items-center gap-3 rounded-full px-4 py-3 text-[16px] font-semibold transition-colors ${on ? "bg-[var(--room-wash)] text-ink" : "text-ink-3 hover:bg-paper/70 hover:text-ink-2"}`}
                >
                  <span className={on ? "text-[var(--room)]" : ""}>
                    <Icon name={n.icon} size={22} strokeWidth={on ? 2 : 1.7} />
                  </span>
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <Link href="/settings" className="press mt-auto flex items-center gap-3 rounded-full px-3 py-2 text-[15px] font-medium text-ink-2 hover:bg-paper/70">
            <PairMark a={me} b={partner} size={30} />
            <span className="truncate">{snap.household.name}</span>
          </Link>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex h-[calc(var(--head-h)+var(--safe-t))] items-center justify-between border-b border-transparent bg-linen px-4 pt-[var(--safe-t)] sm:px-6 lg:px-10">
            <Link href="/home" className="press lg:invisible" aria-label="TwoFold, today">
              <Mark size={26} />
            </Link>
            <div className="flex items-center gap-1">
              {sync !== "live" ? (
                <span className="mr-1">
                  <SyncDot sync={sync} pending={pending} />
                </span>
              ) : (
                <span className="sr-only">
                  <SyncDot sync={sync} pending={pending} />
                </span>
              )}
              <Notifications />
              <Link href="/settings" aria-label="You, your partner and settings" className="press ml-1 inline-flex h-11 items-center rounded-full px-1 hover:bg-paper-2">
                <PairMark a={me} b={partner} size={32} />
              </Link>
            </div>
          </header>
          <main className="px-4 pb-[calc(var(--nav-h)+var(--safe-b)+40px)] pt-1 sm:px-6 lg:px-10 lg:pb-16 lg:pt-4">
            {/* Each screen fades in when you switch tabs: quick, and off for anyone who's asked for less motion. */}
            <div key={active ?? pathname} className="screen-in">
              {children}
            </div>
          </main>
        </div>
      </div>

      {/* Phone tab bar: one-handed reach, Ask in the middle */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-crease bg-paper pb-[var(--safe-b)] lg:hidden">
        <ul className="mx-auto flex h-[var(--nav-h)] max-w-md items-stretch justify-around px-1">
          {nav.map((n, idx) => {
            const on = active === n.href;
            if (n.center)
              return (
                <li key={n.href} className="flex shrink-0 basis-[68px] justify-center">
                  <Link href={n.href} aria-current={on ? "page" : undefined} className="press -mt-3.5 flex flex-col items-center gap-1 text-[11.5px] font-semibold" style={{ color: on ? "var(--color-fern)" : "var(--color-ink-3)" }}>
                    <span className="grid h-[52px] w-[52px] place-items-center rounded-full bg-fern text-paper shadow-[0_6px_16px_-8px_rgba(61,95,76,0.75)] ring-[3px] ring-paper">
                      <Icon name="spark" size={24} strokeWidth={1.9} />
                    </span>
                    <span>{n.label}</span>
                  </Link>
                </li>
              );
            return (
              <li key={n.href} className="min-w-0 basis-0" style={{ flexGrow: idx < centerAt ? rightCount || 1 : leftCount || 1 }}>
                <Link href={n.href} aria-current={on ? "page" : undefined} className={`room-${roomFor(n.href)} press flex h-full flex-col items-center justify-center gap-0.5 whitespace-nowrap text-[11.5px] font-semibold`} style={{ color: on ? "var(--color-ink)" : "var(--color-ink-3)" }}>
                  <span className={`grid h-8 w-12 place-items-center rounded-full transition-colors duration-200 ${on ? "bg-[var(--room-wash)] text-[var(--room)]" : ""}`}>
                    <Icon name={n.icon} size={23} strokeWidth={on ? 2.1 : 1.7} />
                  </span>
                  <span>{n.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

const DOODLE: Record<Room, DoodleName> = { today: "sun", calendar: "calendar", kids: "kids", lists: "lists", us: "us", ask: "ask" };

/**
  Screen title: the slip the screen opens on. A sheet of the room's paper, taped up, with the room's doodle. Kept
  compact (about a fifth of a phone screen) so the screen's real content starts above the fold: a title, at most two
  short lines, and at most one action on the right.
*/
export function PageTitle({ title, children, action, doodle }: { eyebrow?: string; title: React.ReactNode; children?: React.ReactNode; tone?: string; action?: React.ReactNode; doodle?: DoodleName }) {
  const room = roomFor(usePathname());
  return (
    <div className={`room-${room} slip settle mb-5 flex items-center gap-3 py-4 pl-5 pr-3 sm:px-6 sm:py-5`} data-room={room}>
      <Doodle name={doodle ?? DOODLE[room]} size={52} className="doodle-in -ml-1 shrink-0" />
      <div className="min-w-0 flex-1">
        <h1 className="t-title">{title}</h1>
        {children ? <div className="mt-1 line-clamp-2 max-w-xl text-[14.5px] leading-snug text-ink-2">{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
