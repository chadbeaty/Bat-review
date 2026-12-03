"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { PageTitle } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { useHousehold } from "@/components/household";
import { ReminderRow, ReminderSheet, TaskRow } from "@/components/items";
import { UpkeepRow } from "@/components/upkeep";
import { Button, Empty, IconButton, InkMark, Segmented } from "@/components/ui";
import { byTime, calendarBetween, findConflicts, span, type CalItem } from "@/lib/calendar";
import { addDays, addMonths, dayInSentence, formatDay, formatLongDate, formatMonth, formatTime, monthGrid, weekStart } from "@/lib/dates";
import type { Snapshot } from "@/lib/data/types";

/*
  Our Time: the shared calendar. One agenda, plus day, week and month views. Recurring events expand into every
  date they land on; overlapping events are flagged wherever they show.
*/

type View = "agenda" | "day" | "week" | "month";
const VIEWS: { value: View; label: string }[] = [
  { value: "agenda", label: "Agenda" },
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
];
const KIND_INK: Record<string, string> = {
  birthday: "var(--color-rose)",
  anniversary: "var(--color-rose)",
  bill: "var(--color-ochre)",
  deadline: "var(--color-ochre)",
  renewal: "var(--color-ochre)",
  maintenance: "var(--color-walnut)",
  task: "var(--color-fern)",
};
const inkFor = (i: CalItem) => KIND_INK[i.kind] ?? "var(--color-slate)";

function ItemRow({ item, snap, clash }: { item: CalItem; snap: Snapshot; clash?: string | null }) {
  if (item.source === "reminder") {
    const r = snap.reminders.find((x) => x.id === item.id);
    return r ? <ReminderRow reminder={r} on={item.date} clash={clash} /> : null;
  }
  if (item.source === "task") {
    const t = snap.tasks.find((x) => x.id === item.id);
    return t ? <TaskRow task={t} /> : null;
  }
  const m = snap.maintenance.find((x) => x.id === item.id);
  return m ? <UpkeepRow m={m} compact /> : null;
}

function useClashes(items: CalItem[]) {
  return useMemo(() => {
    const map = new Map<string, string>();
    for (const c of findConflicts(items)) {
      map.set(c.a.key, c.b.title);
      map.set(c.b.key, c.a.title);
    }
    return map;
  }, [items]);
}

function Agenda({ items, snap, today, onMore, more }: { items: CalItem[]; snap: Snapshot; today: string; onMore: () => void; more: boolean }) {
  const clashes = useClashes(items);
  const days = useMemo(() => {
    const map = new Map<string, CalItem[]>();
    for (const i of items) map.set(i.date, [...(map.get(i.date) ?? []), i]);
    return [...map];
  }, [items]);
  if (!days.length) {
    return <Empty title="A quiet stretch">Nothing dated coming up. Tell the Brain “soccer practice every Tuesday at 5:30” and it lands here.</Empty>;
  }
  return (
    <>
      <ol className="space-y-6">
        {days.map(([date, rows]) => (
          <li key={date} className="grid gap-x-5 sm:grid-cols-[120px_1fr]">
            <div className="mb-1 sm:pt-3">
              <p className={`text-[16px] font-bold ${date === today ? "text-fern" : "text-ink"}`}>{formatDay(date, today)}</p>
              <p className="text-[12px] text-ink-3">{formatLongDate(date)}</p>
            </div>
            <ul className="sheet divide-y divide-crease px-4">
              {rows.map((r) => (
                <ItemRow key={r.key} item={r} snap={snap} clash={clashes.get(r.key)} />
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {more ? (
        <div className="mt-6 text-center">
          <Button tone="quiet" onClick={onMore}>Show further ahead</Button>
        </div>
      ) : null}
    </>
  );
}

const DAY_START = 6 * 60;
const DAY_END = 23 * 60;
const PX_PER_MIN = 0.9;

/** Lays timed items out in columns so overlapping ones sit side by side. */
function layout(items: CalItem[]) {
  const timed = items.filter((i) => i.start).sort(byTime);
  const placed: { item: CalItem; col: number; cols: number; top: number; height: number }[] = [];
  let group: typeof placed = [];
  let groupEnd = -1;
  const flush = () => {
    const cols = Math.max(1, ...group.map((g) => g.col + 1));
    for (const g of group) g.cols = cols;
    group = [];
  };
  for (const item of timed) {
    const [s, e] = span(item)!;
    if (s >= groupEnd) flush();
    const taken = new Set(group.filter((g) => span(g.item)![1] > s).map((g) => g.col));
    let col = 0;
    while (taken.has(col)) col++;
    const top = (Math.max(s, DAY_START) - DAY_START) * PX_PER_MIN;
    const p = { item, col, cols: 1, top, height: Math.max(28, (Math.min(e, DAY_END) - Math.max(s, DAY_START)) * PX_PER_MIN) };
    placed.push(p);
    group.push(p);
    groupEnd = Math.max(groupEnd, e);
  }
  flush();
  return placed;
}

function DayView({ date, items, snap, today }: { date: string; items: CalItem[]; snap: Snapshot; today: string }) {
  const { memberById } = useHousehold();
  const [open, setOpen] = useState<string | null>(null);
  const day = items.filter((i) => i.date === date);
  const allDay = day.filter((i) => !i.start);
  const placed = layout(day);
  const clashes = useClashes(day);
  const hours = Array.from({ length: (DAY_END - DAY_START) / 60 + 1 }, (_, i) => DAY_START / 60 + i);
  const r = open ? snap.reminders.find((x) => x.id === open) : null;
  return (
    <div>
      {allDay.length ? (
        <ul className="sheet mb-4 divide-y divide-crease px-4" aria-label="All day">
          {allDay.map((i) => (
            <ItemRow key={i.key} item={i} snap={snap} />
          ))}
        </ul>
      ) : null}
      <div className="sheet relative overflow-hidden" style={{ height: (DAY_END - DAY_START) * PX_PER_MIN + 16 }} data-testid="day-grid">
        {hours.map((h) => (
          <div key={h} className="absolute inset-x-0 flex items-start gap-2 border-t border-crease/70 pl-2" style={{ top: (h * 60 - DAY_START) * PX_PER_MIN }}>
            <span className="-mt-px w-11 bg-paper text-[11px] text-ink-4 tabular">{formatTime(`${String(h).padStart(2, "0")}:00`)}</span>
          </div>
        ))}
        {date === today ? <NowLine /> : null}
        <div className="absolute inset-y-0 left-14 right-2">
          {placed.map((p) => (
            <button
              key={p.item.key}
              onClick={() => (p.item.source === "reminder" ? setOpen(p.item.id) : undefined)}
              className="absolute overflow-hidden rounded-md border-l-[3px] bg-paper-2 px-2 py-1 text-left text-[12.5px] leading-tight hover:bg-crease/50"
              style={{ top: p.top, height: p.height, left: `${(p.col / p.cols) * 100}%`, width: `calc(${100 / p.cols}% - 4px)`, borderColor: clashes.has(p.item.key) ? "var(--color-ochre)" : inkFor(p.item) }}
              data-testid="day-event"
            >
              <span className="block truncate font-medium text-ink">{p.item.title}</span>
              <span className="block truncate text-ink-3">
                {formatTime(p.item.start)}
                {p.item.end ? `–${formatTime(p.item.end)}` : ""}
                {p.item.location ? ` · ${p.item.location}` : ""}
              </span>
              {p.item.who ? <InkMark member={memberById(p.item.who)} size={16} className="absolute right-1 top-1" /> : null}
            </button>
          ))}
        </div>
      </div>
      {!day.length ? <p className="mt-3 text-center text-[14px] text-ink-3">Nothing on this day.</p> : null}
      {r ? <ReminderSheet reminder={r} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

function NowLine() {
  const { hour } = useHousehold();
  const [mins] = useState(() => new Date().getMinutes());
  const m = hour * 60 + mins;
  if (m < DAY_START || m > DAY_END) return null;
  return <div className="absolute left-12 right-0 z-10 h-px bg-alert" style={{ top: (m - DAY_START) * PX_PER_MIN }} aria-hidden />;
}

/** Who's busy in the evening (after 6 pm), for spotting a free night together. */
function evening(items: CalItem[], date: string, ids: string[]) {
  const busy = new Set<string>();
  for (const i of items) {
    if (i.date !== date || i.source !== "reminder" || !i.start) continue;
    if (!["appointment", "event", "school", "activity", "general"].includes(i.kind)) continue;
    const s = span(i)!;
    if (s[1] <= 18 * 60) continue;
    if (i.who) busy.add(i.who);
    else ids.forEach((id) => busy.add(id));
  }
  return busy;
}

function WeekView({ start, items, snap, today, onDay }: { start: string; items: CalItem[]; snap: Snapshot; today: string; onDay: (d: string) => void }) {
  const { me, partner } = useHousehold();
  const ids = [me.user_id, ...(partner ? [partner.user_id] : [])];
  const clashes = useClashes(items);
  return (
    <ol className="space-y-2.5">
      {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((d) => {
        const day = items.filter((i) => i.date === d);
        const busy = evening(items, d, ids);
        const free = busy.size === 0;
        if (d < today && !day.length)
          return (
            <li key={d} className="px-4 py-1" data-testid="week-day">
              <button className="text-[14px] text-ink-4 hover:underline" onClick={() => onDay(d)}>
                {formatLongDate(d)} · nothing planned
              </button>
            </li>
          );
        return (
          <li key={d} className="sheet px-4 py-3" data-testid="week-day">
            <div className="flex items-baseline justify-between gap-3">
              <button className={`display text-[18px] hover:underline ${d === today ? "text-slate" : ""}`} onClick={() => onDay(d)}>
                {formatLongDate(d)}
              </button>
              <span className={`text-[12.5px] ${free ? "text-fern" : "text-ink-3"}`}>
                {free
                  ? "Evening free for both of you"
                  : busy.size === ids.length
                    ? "Evening taken"
                    : `${[me, partner].find((m) => m && !busy.has(m.user_id))?.display_name ?? ""} is free this evening`}
              </span>
            </div>
            {day.length ? (
              <ul className="mt-1 divide-y divide-crease">
                {day.map((i) => (
                  <ItemRow key={i.key} item={i} snap={snap} clash={clashes.get(i.key)} />
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-[13.5px] text-ink-4">Nothing planned.</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function MonthView({ month, items, today, onDay }: { month: string; items: CalItem[]; today: string; onDay: (d: string) => void }) {
  const days = monthGrid(month);
  const clashDays = new Set(findConflicts(items).map((c) => c.date));
  return (
    <div className="sheet overflow-hidden" data-testid="month-grid">
      <div className="grid grid-cols-7 border-b border-crease text-center text-[11.5px] text-ink-3">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <span key={d} className="py-1.5">{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const inMonth = d.slice(0, 7) === month.slice(0, 7);
          const day = items.filter((i) => i.date === d);
          return (
            <button
              key={d}
              onClick={() => onDay(d)}
              aria-label={`${formatLongDate(d)}: ${day.length ? day.map((i) => i.title).join(", ") : "nothing planned"}`}
              className={`min-h-[64px] border-b border-r border-crease/70 p-1 text-left align-top hover:bg-paper-2 sm:min-h-[92px] ${inMonth ? "" : "bg-linen/60 text-ink-4"}`}
            >
              <span className={`inline-grid h-6 w-6 place-items-center rounded-full text-[12.5px] tabular ${d === today ? "bg-slate text-paper" : ""}`}>{Number(d.slice(8))}</span>
              {clashDays.has(d) ? <span className="ml-1 text-[10px] text-ochre" title="Overlapping events">overlap</span> : null}
              <span className="mt-0.5 hidden space-y-0.5 sm:block">
                {day.slice(0, 3).map((i) => (
                  <span key={i.key} className="block truncate rounded-sm border-l-2 pl-1 text-[11px] leading-tight text-ink-2" style={{ borderColor: inkFor(i) }}>
                    {i.start ? `${formatTime(i.start)} ` : ""}
                    {i.title}
                  </span>
                ))}
                {day.length > 3 ? <span className="block text-[10.5px] text-ink-3">+{day.length - 3} more</span> : null}
              </span>
              <span className="mt-1 flex flex-wrap gap-0.5 sm:hidden" aria-hidden>
                {day.slice(0, 4).map((i) => (
                  <span key={i.key} className="h-1.5 w-1.5 rounded-full" style={{ background: inkFor(i) }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function OurTime() {
  const { snap, today, me, partner } = useHousehold();
  const params = useSearchParams();
  const router = useRouter();
  const view = (VIEWS.find((v) => v.value === params.get("view"))?.value ?? "agenda") as View;
  const cursor = /^\d{4}-\d{2}-\d{2}$/.test(params.get("d") ?? "") ? params.get("d")! : today;
  const [whose, setWhose] = useState<string>("");
  const [adding, setAdding] = useState(false);
  const [range, setRange] = useState(30);

  const go = (v: View, d = cursor) => router.replace(`/our-time?view=${v}${d !== today ? `&d=${d}` : ""}`, { scroll: false });

  const [from, to] =
    view === "agenda" ? [today, addDays(today, range)]
    : view === "day" ? [cursor, cursor]
    : view === "week" ? [weekStart(cursor), addDays(weekStart(cursor), 6)]
    : [monthGrid(cursor)[0], monthGrid(cursor).at(-1)!];

  const items = useMemo(() => {
    const all = calendarBetween(snap, from, to);
    // Overdue tasks and upkeep show today in the agenda rather than vanishing.
    const late = view === "agenda" ? calendarBetween(snap, addDays(today, -60), addDays(today, -1), { tasks: true, upkeep: true }).filter((i) => i.source !== "reminder").map((i) => ({ ...i, date: today, key: `${i.key}:late` })) : [];
    const merged = [...late, ...all].sort(byTime);
    return whose ? merged.filter((i) => !i.who || i.who === whose) : merged;
  }, [snap, from, to, view, today, whose]);

  const upcomingClashes = useMemo(() => findConflicts(calendarBetween(snap, today, addDays(today, 14), { tasks: false, upkeep: false })), [snap, today]);
  const step = (n: number) => go(view, view === "day" ? addDays(cursor, n) : view === "week" ? addDays(cursor, 7 * n) : addMonths(cursor, n));
  const heading = view === "day" ? formatLongDate(cursor) : view === "week" ? `Week of ${formatLongDate(weekStart(cursor)).split(", ")[1]}` : formatMonth(cursor);

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle
        title="Calendar"
        action={
          <Button tone="ink" icon="plus" onClick={() => setAdding(true)}>
            Add
          </Button>
        }
      />
      <div className="mb-3">
        <Segmented full label="View" value={view} onChange={(v) => go(v)} options={VIEWS} />
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
        <div className="no-scrollbar min-w-0 overflow-x-auto">
          <Segmented
            label="Whose"
            value={whose}
            onChange={setWhose}
            options={[{ value: "", label: "Both" }, { value: me.user_id, label: me.display_name }, ...(partner ? [{ value: partner.user_id, label: partner.display_name }] : [])]}
          />
        </div>
        <Link href="/our-time/plan" className="press -mr-2 inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-2 text-[14.5px] font-semibold text-fern hover:bg-fern-wash">
          <Icon name="calendar" size={17} /> Plan the week
        </Link>
      </div>
      {view !== "agenda" ? (
        <div className="mb-4 flex items-center justify-between gap-1">
          <IconButton icon="back" label="Earlier" onClick={() => step(-1)} />
          <p className="min-w-0 flex-1 truncate text-center text-[16px] font-semibold" aria-live="polite">
            {heading}
          </p>
          {cursor !== today ? (
            <Button size="sm" tone="quiet" onClick={() => go(view, today)}>
              Today
            </Button>
          ) : null}
          <IconButton icon="chevron" label="Later" onClick={() => step(1)} />
        </div>
      ) : null}

      {upcomingClashes.length && view === "agenda" ? (
        <p className="mb-5 flex items-start gap-2 rounded-[var(--radius-md)] bg-ochre-wash px-3.5 py-2.5 text-[14px] leading-snug text-ink-2" role="status" data-testid="clash-banner">
          <Icon name="alert" size={17} className="mt-px shrink-0 text-ochre" />
          <span>
            <span className="font-semibold text-ink">Overlap {/^(today|tomorrow)$/.test(dayInSentence(upcomingClashes[0].date, today)) ? dayInSentence(upcomingClashes[0].date, today) : `on ${dayInSentence(upcomingClashes[0].date, today)}`}:</span> {upcomingClashes[0].a.title} ({formatTime(upcomingClashes[0].a.start)}) and {upcomingClashes[0].b.title} ({formatTime(upcomingClashes[0].b.start)})
            {upcomingClashes.length > 1 ? <span className="text-ink-3">, plus {upcomingClashes.length - 1} more in the next two weeks</span> : null}
          </span>
        </p>
      ) : null}

      {view === "agenda" ? <Agenda items={items} snap={snap} today={today} more={range < 365} onMore={() => setRange(range + 60)} /> : null}
      {view === "day" ? <DayView date={cursor} items={items} snap={snap} today={today} /> : null}
      {view === "week" ? <WeekView start={weekStart(cursor)} items={items} snap={snap} today={today} onDay={(d) => go("day", d)} /> : null}
      {view === "month" ? <MonthView month={cursor} items={items} today={today} onDay={(d) => go("day", d)} /> : null}
      {adding ? <ReminderSheet onClose={() => setAdding(false)} initial={{ remind_on: view === "agenda" ? today : cursor }} /> : null}
    </div>
  );
}

export default function OurTimePage() {
  return (
    <Suspense>
      <OurTime />
    </Suspense>
  );
}
