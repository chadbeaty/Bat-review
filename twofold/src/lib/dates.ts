import { WEEKDAYS, type Recurrence, type Weekday } from "./ai/schema";

/*
  Household dates are plain calendar dates ("YYYY-MM-DD") and wall-clock times ("HH:MM") in the household's time
  zone. They never go through Date objects in local time, so a phone in another zone can't shift a birthday by a day.
*/

export type IsoDate = string;

function toUtc(iso: IsoDate): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUtc(dt: Date): IsoDate {
  return dt.toISOString().slice(0, 10);
}

/** Today's date and time in a time zone. */
export function nowIn(timeZone = "America/Chicago", at: Date = new Date()): { date: IsoDate; time: string; weekday: Weekday; hour: number } {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(at);
  } catch {
    return nowIn("UTC", at);
  }
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const date = `${get("year")}-${get("month")}-${get("day")}`;
  const hour = Number(get("hour")) % 24;
  return { date, time: `${String(hour).padStart(2, "0")}:${get("minute")}`, weekday: weekdayOf(date), hour };
}

export function addDays(iso: IsoDate, n: number): IsoDate {
  const dt = toUtc(iso);
  dt.setUTCDate(dt.getUTCDate() + n);
  return fromUtc(dt);
}

export function addMonths(iso: IsoDate, n: number): IsoDate {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return fromUtc(target);
}

export function diffDays(a: IsoDate, b: IsoDate): number {
  return Math.round((toUtc(a).getTime() - toUtc(b).getTime()) / 86_400_000);
}

export function weekdayOf(iso: IsoDate): Weekday {
  return WEEKDAYS[toUtc(iso).getUTCDay()];
}

/** The nth (1–4) or last (-1) given weekday of the month that `iso` falls in. */
export function nthWeekdayOfMonth(iso: IsoDate, weekday: Weekday, setpos: number): IsoDate {
  const first = `${iso.slice(0, 7)}-01`;
  if (setpos > 0) {
    let d = first;
    while (weekdayOf(d) !== weekday) d = addDays(d, 1);
    return addDays(d, 7 * (setpos - 1));
  }
  let d = addDays(addMonths(first, 1), -1);
  while (weekdayOf(d) !== weekday) d = addDays(d, -1);
  return d;
}

/** The next date after `from` that a recurrence lands on (ignores `until`; see nextWithin). */
export function nextOccurrence(from: IsoDate, r: Recurrence): IsoDate {
  const interval = Math.max(1, r.interval ?? 1);
  if (r.freq === "monthly" && r.setpos && r.weekdays?.length) {
    const wd = r.weekdays[0];
    // This month's slot if it's still ahead, otherwise the one `interval` months on.
    const here = nthWeekdayOfMonth(from, wd, r.setpos);
    if (here > from) return here;
    return nthWeekdayOfMonth(addMonths(`${from.slice(0, 7)}-01`, interval), wd, r.setpos);
  }
  switch (r.freq) {
    case "daily":
      return addDays(from, interval);
    case "weekly": {
      const days = r.weekdays?.length ? r.weekdays : null;
      if (!days) return addDays(from, 7 * interval);
      // Next listed weekday in this week; otherwise the first listed weekday `interval` weeks on.
      for (let i = 1; i <= 7; i++) {
        const d = addDays(from, i);
        const wrapped = WEEKDAYS.indexOf(weekdayOf(d)) <= WEEKDAYS.indexOf(weekdayOf(from));
        if (days.includes(weekdayOf(d))) return wrapped && interval > 1 ? addDays(d, 7 * (interval - 1)) : d;
      }
      return addDays(from, 7 * interval);
    }
    case "monthly":
      return addMonths(from, interval);
    case "yearly":
      return addMonths(from, 12 * interval);
  }
}

/** The next date, or null once the series has ended (`until`). */
export function nextWithin(from: IsoDate, r: Recurrence): IsoDate | null {
  const d = nextOccurrence(from, r);
  return r.until && d > r.until ? null : d;
}

/** Rolls a recurring date forward until it's on or after `today` (stops at the last date of a finished series). */
export function upcomingOccurrence(start: IsoDate, r: Recurrence | null | undefined, today: IsoDate): IsoDate {
  if (!r) return start;
  let d = start;
  for (let i = 0; i < 1000 && d < today; i++) {
    const n = nextWithin(d, r);
    if (!n) return d;
    d = n;
  }
  return d;
}

/** Every date a (possibly recurring) item lands on between `from` and `to`, inclusive. */
export function occurrencesBetween(start: IsoDate, r: Recurrence | null | undefined, from: IsoDate, to: IsoDate, limit = 400): IsoDate[] {
  if (!r) return start >= from && start <= to ? [start] : [];
  const out: IsoDate[] = [];
  let d: IsoDate | null = start;
  // Jump close to the window first, so a daily item that started years ago stays cheap.
  if (d < from && r.freq === "daily") d = addDays(d, Math.floor(diffDays(from, d) / Math.max(1, r.interval ?? 1)) * Math.max(1, r.interval ?? 1));
  for (let i = 0; d && d <= to && i < 5000 && out.length < limit; i++) {
    if (d >= from && (!r.until || d <= r.until)) out.push(d);
    d = nextWithin(d, r);
  }
  return out;
}

export type EveryUnit = "days" | "weeks" | "months" | "years";
export function addEvery(iso: IsoDate, n: number, unit: EveryUnit): IsoDate {
  switch (unit) {
    case "days":
      return addDays(iso, n);
    case "weeks":
      return addDays(iso, 7 * n);
    case "months":
      return addMonths(iso, n);
    case "years":
      return addMonths(iso, 12 * n);
  }
}

export function describeEvery(n: number, unit: EveryUnit): string {
  const one = unit.slice(0, -1);
  if (n === 1) return `Every ${one}`;
  if (unit === "months" && n === 12) return "Every year";
  if (unit === "months" && n === 6) return "Twice a year";
  if (unit === "months" && n === 3) return "Every 3 months";
  return `Every ${n} ${unit}`;
}

/** Minutes since midnight for "HH:MM[:SS]". */
export function minutesOf(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}

export function hhmm(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** The UTC instant of a wall-clock date and time in a time zone (DST-safe). */
export function zonedInstant(date: IsoDate, time: string, timeZone: string): Date {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  // Two passes handle the offset changing across a DST boundary.
  let t = guess;
  for (let i = 0; i < 2; i++) {
    const local = nowIn(timeZone, new Date(t));
    const asUtc = Date.UTC(Number(local.date.slice(0, 4)), Number(local.date.slice(5, 7)) - 1, Number(local.date.slice(8, 10)), local.hour, Number(local.time.slice(3, 5)));
    t += guess - asUtc;
  }
  return new Date(t);
}

/** Monday-first week containing `iso`. */
export function weekStart(iso: IsoDate): IsoDate {
  const i = WEEKDAYS.indexOf(weekdayOf(iso));
  return addDays(iso, -((i + 6) % 7));
}

export function monthGrid(iso: IsoDate): IsoDate[] {
  const first = `${iso.slice(0, 7)}-01`;
  const start = weekStart(first);
  const last = addDays(addMonths(first, 1), -1);
  const days: IsoDate[] = [];
  for (let d = start; d <= last || days.length % 7 !== 0; d = addDays(d, 1)) days.push(d);
  return days;
}

export function formatMonth(iso: IsoDate): string {
  const dt = toUtc(iso);
  return `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "Today", "Tomorrow", "Friday", "Dec 12", "Jan 4, 2028", "Yesterday", "3 days ago". */
export function formatDay(iso: IsoDate, today: IsoDate): string {
  const diff = diffDays(iso, today);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff < 0 && diff > -7) return `${-diff} days ago`;
  const dt = toUtc(iso);
  if (diff > 1 && diff < 7) return DAY_NAMES[dt.getUTCDay()];
  const base = `${MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
  return dt.getUTCFullYear() === toUtc(today).getUTCFullYear() ? base : `${base}, ${dt.getUTCFullYear()}`;
}

/** formatDay for the middle of a sentence: "tomorrow", "3 days ago", but "Sunday" and "Feb 5" keep their capitals. */
export function dayInSentence(iso: IsoDate, today: IsoDate): string {
  const d = formatDay(iso, today);
  return /^(Today|Tomorrow|Yesterday)$/.test(d) ? d.toLowerCase() : d;
}

export function formatLongDate(iso: IsoDate): string {
  const dt = toUtc(iso);
  return `${DAY_NAMES[dt.getUTCDay()]}, ${MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
}

/** "17:30" or "17:30:00" → "5:30 pm"; "09:00" → "9 am". */
export function formatTime(t: string | null | undefined): string {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return m ? `${hour}:${String(m).padStart(2, "0")} ${suffix}` : `${hour} ${suffix}`;
}

const DAY_WORDS: Record<Weekday, string> = { SU: "Sunday", MO: "Monday", TU: "Tuesday", WE: "Wednesday", TH: "Thursday", FR: "Friday", SA: "Saturday" };

const ORDINAL: Record<string, string> = { "1": "first", "2": "second", "3": "third", "4": "fourth", "-1": "last" };

export function describeRecurrence(r: Recurrence | null | undefined): string {
  if (!r) return "";
  const base = describeBase(r);
  if (!r.until) return base;
  const [, m, d] = r.until.split("-").map(Number);
  return `${base}, until ${MONTHS[m - 1]} ${d}`;
}

function describeBase(r: Recurrence): string {
  const n = r.interval ?? 1;
  if (r.freq === "monthly" && r.setpos && r.weekdays?.length) {
    const what = `The ${ORDINAL[String(r.setpos)]} ${DAY_WORDS[r.weekdays[0]]}`;
    return n === 1 ? `${what} of every month` : `${what}, every ${n} months`;
  }
  switch (r.freq) {
    case "daily":
      return n === 1 ? "Every day" : `Every ${n} days`;
    case "weekly": {
      const days = r.weekdays?.length ? r.weekdays.map((d) => DAY_WORDS[d]).join(", ") : "";
      if (n === 1) return days ? `Every ${days}` : "Every week";
      if (n === 2) return days ? `Every other ${days}` : "Every other week";
      return `Every ${n} weeks${days ? ` on ${days}` : ""}`;
    }
    case "monthly":
      return n === 1 ? "Every month" : n === 12 ? "Every year" : `Every ${n} months`;
    case "yearly":
      return n === 1 ? "Every year" : `Every ${n} years`;
  }
}

export function greetingFor(hour: number): string {
  if (hour < 5) return "Still up, you two?";
  if (hour < 12) return "Good morning, you two.";
  if (hour < 17) return "Good afternoon, you two.";
  return "Good evening, you two.";
}
