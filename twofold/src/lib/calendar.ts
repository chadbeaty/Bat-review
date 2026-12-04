import type { Recurrence } from "./ai/schema";
import { addDays, minutesOf, occurrencesBetween, zonedInstant, type IsoDate } from "./dates";
import type { Maintenance, Reminder, Snapshot, Task } from "./data/types";

/*
  One view of everything with a date: reminders and events, dated tasks, and upkeep. Used by Our Time, the briefing,
  the calendar feed and the notification job, so they always agree.
*/

export type CalSource = "reminder" | "task" | "maintenance";
export type CalItem = {
  key: string; // source + id + date, unique per occurrence
  id: string;
  source: CalSource;
  title: string;
  date: IsoDate;
  start: string | null; // "HH:MM"
  end: string | null;
  kind: string; // reminder kind, "task" or "maintenance"
  who: string | null; // user id it belongs to, null = both of us
  location: string | null;
  amount: number | null;
  recurring: boolean;
  person: string | null;
};

const hm = (t: string | null | undefined) => (t ? t.slice(0, 5) : null);

export function reminderOccurrences(r: Reminder, from: IsoDate, to: IsoDate): CalItem[] {
  if (r.deleted_at || r.done) return [];
  return occurrencesBetween(r.remind_on, r.recurrence as Recurrence | null, from, to).map((date) => ({
    key: `r:${r.id}:${date}`,
    id: r.id,
    source: "reminder",
    title: r.title,
    date,
    start: hm(r.remind_time),
    end: hm(r.end_time),
    kind: r.kind,
    who: r.for_user_id,
    location: r.location,
    amount: r.amount,
    recurring: Boolean(r.recurrence),
    person: r.related_person,
  }));
}

/** Open tasks show on their due date only (the next turn of a recurring task is created when it's done). */
export function taskOccurrence(t: Task, from: IsoDate, to: IsoDate): CalItem[] {
  if (t.deleted_at || t.status === "done" || !t.due_date || t.due_date < from || t.due_date > to) return [];
  return [{ key: `t:${t.id}`, id: t.id, source: "task", title: t.title, date: t.due_date, start: hm(t.due_time), end: null, kind: "task", who: t.assignee_id, location: null, amount: t.estimated_cost, recurring: Boolean(t.recurrence), person: t.related_person }];
}

export function maintenanceOccurrence(m: Maintenance, from: IsoDate, to: IsoDate): CalItem[] {
  if (m.deleted_at || !m.next_due || m.next_due < from || m.next_due > to) return [];
  return [{ key: `m:${m.id}`, id: m.id, source: "maintenance", title: m.title, date: m.next_due, start: null, end: null, kind: "maintenance", who: m.assignee_id, location: null, amount: null, recurring: true, person: null }];
}

export function calendarBetween(snap: Pick<Snapshot, "reminders" | "tasks" | "maintenance">, from: IsoDate, to: IsoDate, opts: { tasks?: boolean; upkeep?: boolean } = {}): CalItem[] {
  const out = [
    ...snap.reminders.flatMap((r) => reminderOccurrences(r, from, to)),
    ...(opts.tasks === false ? [] : snap.tasks.flatMap((t) => taskOccurrence(t, from, to))),
    ...(opts.upkeep === false ? [] : (snap.maintenance ?? []).flatMap((m) => maintenanceOccurrence(m, from, to))),
  ];
  return out.sort(byTime);
}

export function byTime(a: CalItem, b: CalItem): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (!a.start !== !b.start) return a.start ? 1 : -1; // all-day first
  if (a.start && b.start && a.start !== b.start) return a.start < b.start ? -1 : 1;
  return a.title.localeCompare(b.title);
}

/** Things that take up time (and so can clash). Birthdays, bills and to-dos don't block an evening. */
export const BLOCKING = new Set(["appointment", "event", "school", "activity", "general"]);
export const DEFAULT_MINUTES = 60;

export function span(i: CalItem): [number, number] | null {
  if (!i.start) return null;
  const s = minutesOf(i.start);
  let e = i.end ? minutesOf(i.end) : s + DEFAULT_MINUTES;
  if (e <= s) e = s + DEFAULT_MINUTES;
  return [s, e];
}

export type Conflict = { date: IsoDate; a: CalItem; b: CalItem };

/** Timed events on the same day that overlap. */
export function findConflicts(items: CalItem[]): Conflict[] {
  const timed = items.filter((i) => i.source === "reminder" && BLOCKING.has(i.kind) && i.start);
  const out: Conflict[] = [];
  for (let x = 0; x < timed.length; x++) {
    for (let y = x + 1; y < timed.length; y++) {
      const a = timed[x];
      const b = timed[y];
      if (a.date !== b.date || a.id === b.id) continue;
      const [as, ae] = span(a)!;
      const [bs, be] = span(b)!;
      if (as < be && bs < ae) out.push({ date: a.date, a, b });
    }
  }
  return out;
}

/** Would a new timed item clash with what's already on the calendar? */
export function clashesWith(snap: Pick<Snapshot, "reminders" | "tasks" | "maintenance">, draft: { date: IsoDate; start: string | null; end?: string | null; ignoreId?: string }): CalItem[] {
  if (!draft.start) return [];
  const probe: CalItem = { key: "probe", id: "probe", source: "reminder", title: "", date: draft.date, start: draft.start, end: draft.end ?? null, kind: "event", who: null, location: null, amount: null, recurring: false, person: null };
  const day = calendarBetween(snap, draft.date, draft.date, { tasks: false, upkeep: false }).filter((i) => i.id !== draft.ignoreId);
  return findConflicts([probe, ...day]).filter((c) => c.a === probe || c.b === probe).map((c) => (c.a === probe ? c.b : c.a));
}

/** Evenings (from 6 pm) with nothing blocking them: candidates for a date night or family time. */
export function freeEvenings(items: CalItem[], from: IsoDate, days: number): IsoDate[] {
  const out: IsoDate[] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    const busy = items.some((it) => it.date === d && it.source === "reminder" && BLOCKING.has(it.kind) && (() => {
      const s = span(it);
      return s ? s[1] > 18 * 60 : false;
    })());
    if (!busy) out.push(d);
  }
  return out;
}

/* ── Alerts ─────────────────────────────────────────────────────────────────────────────────────── */

/** Minutes before. All-day items are measured from 9:00 on the day. */
export function defaultAlerts(kind: string, timed: boolean): number[] {
  switch (kind) {
    case "appointment":
      return timed ? [1440, 60] : [1440, 0];
    case "event":
    case "school":
    case "activity":
      return timed ? [60] : [0];
    case "bill":
    case "deadline":
    case "renewal":
      return [4320, 0]; // three days ahead, and on the day
    case "birthday":
    case "anniversary":
      return [10080, 0]; // a week ahead to plan, and on the day
    case "maintenance":
      return [0];
    default:
      return [0];
  }
}

export const ALERT_CHOICES: { value: number; label: string }[] = [
  { value: 0, label: "At the time" },
  { value: 15, label: "15 minutes before" },
  { value: 60, label: "1 hour before" },
  { value: 120, label: "2 hours before" },
  { value: 1440, label: "1 day before" },
  { value: 4320, label: "3 days before" },
  { value: 10080, label: "1 week before" },
];

export function alertLabel(min: number): string {
  return ALERT_CHOICES.find((c) => c.value === min)?.label ?? (min % 1440 === 0 ? `${min / 1440} days before` : `${min} minutes before`);
}

export type DueAlert = { key: string; item: CalItem; at: Date; minutesBefore: number };

/**
  Alerts that should fire in (since, until]. Pure: the notification job and tests call it with the household's
  items and time zone. A snoozed reminder fires once at its snooze time instead.
*/
export function dueAlerts(snap: Pick<Snapshot, "reminders" | "tasks" | "maintenance">, timeZone: string, since: Date, until: Date): DueAlert[] {
  const from = addDays(isoIn(since, timeZone), -1);
  const to = addDays(isoIn(until, timeZone), 8); // alerts up to a week ahead
  const items = calendarBetween(snap, from, to);
  const reminders = new Map(snap.reminders.map((r) => [r.id, r]));
  const out: DueAlert[] = [];
  for (const item of items) {
    const r = item.source === "reminder" ? reminders.get(item.id) : null;
    const base = zonedInstant(item.date, item.start ?? "09:00", timeZone);
    if (r?.snoozed_until) {
      const at = new Date(r.snoozed_until);
      if (at > since && at <= until) out.push({ key: `${item.key}:snooze:${r.snoozed_until}`, item, at, minutesBefore: 0 });
      if (at > since) continue; // snoozed: hold the regular alerts until then
    }
    const offsets = r?.alerts ?? defaultAlerts(item.kind, Boolean(item.start));
    for (const m of offsets) {
      const at = new Date(base.getTime() - m * 60_000);
      if (at > since && at <= until) out.push({ key: `${item.key}:${m}`, item, at, minutesBefore: m });
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

function isoIn(at: Date, timeZone: string): IsoDate {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** Is a wall-clock time inside quiet hours (which may wrap past midnight)? */
export function inQuietHours(time: string, start: string | null | undefined, end: string | null | undefined): boolean {
  if (!start || !end) return false;
  const t = minutesOf(time);
  const s = minutesOf(start);
  const e = minutesOf(end);
  if (s === e) return false;
  return s < e ? t >= s && t < e : t >= s || t < e;
}

export function alertText(a: DueAlert, fmtTime: (t: string | null) => string): { title: string; body: string } {
  const { item, minutesBefore: m } = a;
  const when = item.start ? fmtTime(item.start) : "";
  const money = item.amount != null ? ` · $${item.amount.toFixed(item.amount % 1 ? 2 : 0)}` : "";
  const where = item.location ? ` · ${item.location}` : "";
  if (m === 0) return { title: item.title, body: item.start ? `Now${where}` : item.kind === "maintenance" ? "Due today" : `Today${money}` };
  const lead = m >= 1440 ? (m === 1440 ? "Tomorrow" : m === 10080 ? "In a week" : `In ${Math.round(m / 1440)} days`) : m >= 60 ? `In ${Math.round(m / 60)} hour${m >= 120 ? "s" : ""}` : `In ${m} minutes`;
  return { title: item.title, body: `${lead}${when ? ` at ${when}` : ""}${where}${money}` };
}
