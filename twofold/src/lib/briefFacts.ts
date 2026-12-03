import { calendarBetween, findConflicts, freeEvenings } from "./calendar";
import { addDays, formatDay, formatTime, weekdayOf, type IsoDate } from "./dates";
import type { Snapshot } from "./data/types";
import { planWeek } from "./weekly";

/*
  What a briefing may say, as a small fact sheet built from the household's own data. Both the AI writer and the
  on-device writer work only from these facts, so the AI can't invent anything that isn't on the calendar or the
  lists. With "use household context" off, partners and children are named generically.
*/

type Thing = { title: string; when?: string; who?: string; where?: string; amount?: number };

export type DailyFacts = {
  kind: "daily";
  date: IsoDate;
  weekday: string;
  writer: string;
  today: Thing[];
  overdue: Thing[];
  soon: Thing[];
  bills: Thing[];
  upkeep: Thing[];
  clashes: string[];
  unassignedSoon: number;
  shopping: number;
  freeTonight: boolean;
};

export type WeeklyFacts = {
  kind: "weekly";
  from: IsoDate;
  to: IsoDate;
  writer: string;
  busiestDay: string | null;
  events: number;
  highlights: Thing[];
  clashes: string[];
  unassigned: string[];
  overdue: number;
  bills: Thing[];
  upkeep: string[];
  shopping: number;
  freeEvenings: string[];
  load: { name: string; tasks: number; events: number }[];
};

export type BriefFacts = DailyFacts | WeeklyFacts;

const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const dayName = (d: IsoDate) => DAY[["SU", "MO", "TU", "WE", "TH", "FR", "SA"].indexOf(weekdayOf(d))];

function namer(snap: Snapshot, meId: string, share: boolean) {
  const real = new Map(snap.members.map((m) => [m.user_id, m.display_name]));
  const generic = new Map(snap.members.map((m) => [m.user_id, m.user_id === meId ? "you" : "your partner"]));
  const scrub = (s: string) => {
    if (share) return s;
    let out = s;
    for (const p of snap.people) out = out.replace(new RegExp(`\\b${p.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g"), p.kind === "child" ? "your child" : "family");
    for (const m of snap.members) out = out.replace(new RegExp(`\\b${m.display_name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g"), generic.get(m.user_id)!);
    return out;
  };
  return { who: (id: string | null) => (id ? (share ? real.get(id) : generic.get(id)) : undefined), scrub };
}

export function dailyFacts(snap: Snapshot, today: IsoDate, meId: string, share = true): DailyFacts {
  const { who, scrub } = namer(snap, meId, share);
  const cal = calendarBetween(snap, today, addDays(today, 7));
  const todays = cal.filter((i) => i.date === today);
  const soon = cal.filter((i) => i.date > today && i.source === "reminder" && ["birthday", "anniversary", "appointment", "school"].includes(i.kind)).slice(0, 5);
  const open = snap.tasks.filter((t) => t.status === "open" && !t.deleted_at);
  const overdue = open.filter((t) => t.due_date && t.due_date < today).slice(0, 5);
  const bills = snap.reminders
    .filter((r) => ["bill", "deadline", "renewal"].includes(r.kind) && !r.done && !r.deleted_at && r.remind_on <= addDays(today, 7))
    .map((r) => ({ title: scrub(r.title), when: r.remind_on < today ? "past due" : formatDay(r.remind_on, today), amount: r.amount ?? undefined }));
  const upkeep = (snap.maintenance ?? []).filter((m) => m.next_due && m.next_due <= addDays(today, 3)).map((m) => ({ title: scrub(m.title), when: m.next_due! < today ? "past due" : formatDay(m.next_due!, today), who: who(m.assignee_id) }));
  return {
    kind: "daily",
    date: today,
    weekday: dayName(today),
    writer: share ? (snap.members.find((m) => m.user_id === meId)?.display_name ?? "you") : "you",
    today: todays.filter((i) => i.source !== "maintenance").map((i) => ({ title: scrub(i.title), when: i.start ? `${formatTime(i.start)}${i.end ? `–${formatTime(i.end)}` : ""}` : "all day", who: who(i.who), where: i.location ? scrub(i.location) : undefined })),
    overdue: overdue.map((t) => ({ title: scrub(t.title), when: formatDay(t.due_date!, today), who: who(t.assignee_id) })),
    soon: soon.map((i) => ({ title: scrub(i.title), when: formatDay(i.date, today) })),
    bills,
    upkeep,
    clashes: findConflicts(cal.filter((i) => i.date === today)).map((c) => `${scrub(c.a.title)} and ${scrub(c.b.title)}`),
    unassignedSoon: open.filter((t) => !t.assignee_id && t.due_date && t.due_date <= addDays(today, 3)).length,
    shopping: snap.items.filter((i) => !i.purchased && !i.deleted_at).length,
    freeTonight: freeEvenings(cal, today, 1).length === 1,
  };
}

export function weeklyFacts(snap: Snapshot, from: IsoDate, meId: string, share = true): WeeklyFacts {
  const { who, scrub } = namer(snap, meId, share);
  const plan = planWeek(snap, from);
  const busiest = [...plan.days].sort((a, b) => b.items.length - a.items.length)[0];
  const highlights = plan.days
    .flatMap((d) => d.items.filter((i) => i.source === "reminder" && !["bill", "deadline", "renewal"].includes(i.kind)).map((i) => ({ title: scrub(i.title), when: `${dayName(d.date)}${i.start ? ` ${formatTime(i.start)}` : ""}`, who: who(i.who) })))
    .slice(0, 8);
  return {
    kind: "weekly",
    from: plan.from,
    to: plan.to,
    writer: share ? (snap.members.find((m) => m.user_id === meId)?.display_name ?? "you") : "you",
    busiestDay: busiest && busiest.items.length >= 3 ? dayName(busiest.date) : null,
    events: plan.days.reduce((n, d) => n + d.items.filter((i) => i.source === "reminder").length, 0),
    highlights,
    clashes: plan.conflicts.map((c) => `${dayName(c.date)}: ${scrub(c.a.title)} and ${scrub(c.b.title)}`),
    unassigned: plan.unassigned.slice(0, 6).map((t) => scrub(t.title)),
    overdue: plan.overdue.length,
    bills: plan.money.map(({ r, on }) => ({ title: scrub(r.title), when: on < plan.from ? "past due" : dayName(on), amount: r.amount ?? undefined })),
    upkeep: plan.upkeep.map((m) => scrub(m.title)),
    shopping: plan.shopping,
    freeEvenings: plan.freeEvenings.map(dayName),
    load: share ? plan.load : plan.load.map((l, i) => ({ ...l, name: i === 0 ? "one of you" : "the other" })),
  };
}

/** Stable short hash of the facts, to know when a cached briefing is out of date. */
export function factsHash(f: BriefFacts): string {
  const s = JSON.stringify(f);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

const N = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const n = (x: number) => N[x] ?? String(x);
// Lower-case a leading word for mid-sentence use, but keep names, weekdays and months ("Iris's recital", "Sunday", "Dec 14").
const KEEP = /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|I)\b|^[A-Z][\w-]*'s\b|^[A-Z]{2,}/;
const lower = (s: string) => (KEEP.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const usd = (a: number) => `$${a.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/** The on-device writer: plain, calm sentences from the same facts. */
export function writeLocally(f: BriefFacts): string {
  const parts: string[] = [];
  if (f.kind === "daily") {
    if (!f.today.length) parts.push("Nothing is scheduled today.");
    else {
      const named = f.today.slice(0, 2).map((t) => { const title = lower(t.title); return t.when && t.when !== "all day" ? `${title} at ${t.when.split("–")[0]}` : title; });
      parts.push(`${n(f.today.length)} thing${f.today.length === 1 ? "" : "s"} on today${f.today.length > 2 ? ", starting with" : ":"} ${list(named)}.`);
    }
    if (f.clashes.length) parts.push(`Heads up: ${f.clashes[0]} overlap.`);
    if (f.overdue.length) parts.push(`${n(f.overdue.length)} task${f.overdue.length === 1 ? " has" : "s have"} slipped past ${f.overdue.length === 1 ? "its" : "their"} date.`);
    const late = f.bills.filter((b) => b.when === "past due");
    const due = f.bills.filter((b) => b.when !== "past due");
    if (late.length) parts.push(`${list(late.map((b) => b.title))} ${late.length === 1 ? "is" : "are"} past due.`);
    else if (due.length) parts.push(`${due[0].title} is due ${lower(due[0].when!)}${due[0].amount ? ` (${usd(due[0].amount)})` : ""}.`);
    if (f.upkeep.length) parts.push(`${f.upkeep[0].title} is ${f.upkeep[0].when === "past due" ? "past due" : `due ${lower(f.upkeep[0].when!)}`}.`);
    const occasion = f.soon.find((s) => /birthday|anniversary/i.test(s.title));
    if (occasion) parts.push(`${occasion.title} is ${lower(occasion.when!)}.`);
    if (f.shopping) parts.push(`${n(f.shopping)} thing${f.shopping === 1 ? " is" : "s are"} on the shopping list.`);
    return parts.slice(0, 5).join(" ");
  }
  parts.push(f.events ? `${n(f.events)} thing${f.events === 1 ? "" : "s"} on the calendar this week${f.busiestDay ? `, with ${f.busiestDay} the busiest` : ""}.` : "A quiet week on the calendar.");
  if (f.clashes.length) parts.push(`${n(f.clashes.length)} clash${f.clashes.length === 1 ? "" : "es"} to sort out (${f.clashes[0]}).`);
  if (f.unassigned.length) parts.push(`${n(f.unassigned.length)} job${f.unassigned.length === 1 ? " needs" : "s need"} an owner, like ${lower(f.unassigned[0])}.`);
  if (f.bills.length) {
    const total = f.bills.reduce((s, b) => s + (b.amount ?? 0), 0);
    parts.push(`${n(f.bills.length)} bill${f.bills.length === 1 ? "" : "s"} or deadline${f.bills.length === 1 ? "" : "s"}${total ? `, about ${usd(total)}` : ""}.`);
  }
  if (f.upkeep.length) parts.push(`Upkeep: ${lower(list(f.upkeep.slice(0, 2)))}.`);
  parts.push(f.freeEvenings.length ? `You're both free ${list(f.freeEvenings.slice(0, 3))} evening${f.freeEvenings.length === 1 ? "" : "s"}. A good night for a date?` : "Every evening has something on. Maybe trade one?");
  return parts.join(" ");
}
