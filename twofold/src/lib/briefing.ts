import { diffDays, formatDay, formatTime, greetingFor, upcomingOccurrence } from "./dates";
import type { Maintenance, Member, Note, Reminder, Snapshot, Task } from "./data/types";

/*
  The daily view, computed on the device from the household's own data: no AI call, no cost, nothing leaves the
  phone. (An AI-written briefing comes in milestone 2 and will build on this.)
*/

export type BriefItem = {
  key: string;
  kind: "task" | "reminder" | "note" | "upkeep";
  title: string;
  when: string | null;
  date: string | null;
  time: string | null;
  who: Member | null;
  overdue: boolean;
  label?: string;
  task?: Task;
  reminder?: Reminder;
  note?: Note;
  upkeep?: Maintenance;
};

export type Suggestion = { id: string; text: string; href?: string; capture?: string; icon?: "heart" | "person" | "cart" | "repeat" | "sun" | "bread" | "calendar" };

export type Brief = {
  greeting: string;
  summary: string;
  today: BriefItem[];
  priorities: BriefItem[];
  upcoming: BriefItem[];
  suggestion: Suggestion | null;
  /** A few things TwoFold noticed, most useful first (at most three). */
  suggestions: Suggestion[];
  openShopping: number;
};

const REMINDER_LABEL: Record<Reminder["kind"], string> = {
  general: "Reminder",
  birthday: "Birthday",
  anniversary: "Anniversary",
  appointment: "Appointment",
  bill: "Bill",
  deadline: "Deadline",
  event: "Event",
  renewal: "Renewal",
  school: "School",
  activity: "Activity",
};

function member(snap: Snapshot, id: string | null): Member | null {
  return id ? (snap.members.find((m) => m.user_id === id) ?? null) : null;
}

function taskItem(snap: Snapshot, t: Task, today: string): BriefItem {
  return {
    key: `t:${t.id}`,
    kind: "task",
    title: t.title,
    date: t.due_date,
    time: t.due_time,
    when: t.due_date ? `${formatDay(t.due_date, today)}${t.due_time ? `, ${formatTime(t.due_time)}` : ""}` : null,
    who: member(snap, t.assignee_id),
    overdue: Boolean(t.due_date && t.due_date < today),
    task: t,
  };
}

function reminderItem(snap: Snapshot, r: Reminder, today: string): BriefItem {
  const date = upcomingOccurrence(r.remind_on, r.recurrence, today);
  return {
    key: `r:${r.id}`,
    kind: "reminder",
    title: r.title,
    date,
    time: r.remind_time,
    when: `${formatDay(date, today)}${r.remind_time ? `, ${formatTime(r.remind_time)}` : ""}`,
    who: member(snap, r.for_user_id),
    overdue: !r.recurrence && r.remind_on < today,
    label: REMINDER_LABEL[r.kind],
    reminder: r,
  };
}

function upkeepItem(snap: Snapshot, m: Maintenance, today: string): BriefItem {
  return { key: `m:${m.id}`, kind: "upkeep", title: m.title, date: m.next_due, time: null, when: formatDay(m.next_due!, today), who: member(snap, m.assignee_id), overdue: m.next_due! < today, label: "Upkeep", upkeep: m };
}

function byWhen(a: BriefItem, b: BriefItem) {
  return (a.date ?? "9999").localeCompare(b.date ?? "9999") || (a.time ?? "99").localeCompare(b.time ?? "99");
}

function scoreTask(t: Task, today: string): number {
  let s = 0;
  if (t.due_date) {
    const d = diffDays(t.due_date, today);
    if (d < 0) s += 100 + Math.min(-d, 30);
    else if (d === 0) s += 80;
    else if (d <= 3) s += 50 - d * 5;
    else if (d <= 7) s += 20;
  }
  if (t.priority === "high") s += 30;
  if (t.priority === "low") s -= 15;
  if (!t.assignee_id && t.due_date && diffDays(t.due_date, today) <= 7) s += 10;
  return s;
}

function words(n: number): string {
  return ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"][n] ?? String(n);
}

export function buildBrief(snap: Snapshot, today: string, hour: number, me: string): Brief {
  const openTasks = snap.tasks.filter((t) => t.status === "open" && !t.deleted_at);
  const openReminders = snap.reminders.filter((r) => !r.done && !r.deleted_at);

  const todayItems = [
    ...openReminders.map((r) => reminderItem(snap, r, today)).filter((i) => i.date === today),
    ...openTasks.filter((t) => t.due_date === today).map((t) => taskItem(snap, t, today)),
    ...(snap.maintenance ?? []).filter((m) => m.next_due && m.next_due <= today).map((m) => upkeepItem(snap, m, today)),
  ].sort(byWhen);

  const todayKeys = new Set(todayItems.map((i) => i.key));
  const priorities = openTasks
    .map((t) => ({ t, s: scoreTask(t, today) }))
    .filter(({ t, s }) => s >= 25 && !todayKeys.has(`t:${t.id}`))
    .sort((a, b) => b.s - a.s)
    .slice(0, 5)
    .map(({ t }) => taskItem(snap, t, today));

  const upcoming = [
    ...openReminders.map((r) => reminderItem(snap, r, today)),
    ...openTasks.filter((t) => t.due_date && t.due_date > today && (t.priority === "high" || t.recurrence)).map((t) => taskItem(snap, t, today)),
    ...snap.notes
      .filter((n) => n.on_date && n.on_date > today && n.status === "open")
      .map((n): BriefItem => ({ key: `n:${n.id}`, kind: "note", title: n.title, date: n.on_date, time: null, when: formatDay(n.on_date!, today), who: null, overdue: false, note: n })),
    ...(snap.maintenance ?? []).filter((m) => m.next_due && m.next_due > today).map((m) => upkeepItem(snap, m, today)),
  ]
    .filter((i) => i.date && i.date > today && diffDays(i.date, today) <= 30 && !priorities.some((p) => p.key === i.key))
    .sort(byWhen)
    .slice(0, 6);

  const openShopping = snap.items.filter((i) => !i.purchased && !i.deleted_at).length;
  const overdue = openTasks.filter((t) => t.due_date && t.due_date < today).length;

  const parts: string[] = [];
  if (todayItems.length === 0) parts.push("Nothing is scheduled today.");
  else {
    const named = todayItems.slice(0, 2).map((i) => (i.time ? `${i.title.toLowerCase().startsWith("our") ? i.title : i.title} at ${formatTime(i.time)}` : i.title));
    parts.push(`${words(todayItems.length)} thing${todayItems.length === 1 ? "" : "s"} on today${todayItems.length > 2 ? ", starting with" : ":"} ${named.join(" and ")}.`);
  }
  if (overdue) parts.push(`${words(overdue)} task${overdue === 1 ? " has" : "s have"} slipped past ${overdue === 1 ? "its" : "their"} date.`);
  const soonDate = upcoming.find((i) => i.reminder && (i.reminder.kind === "birthday" || i.reminder.kind === "anniversary") && diffDays(i.date!, today) <= 14);
  if (soonDate) parts.push(`${soonDate.title} is ${diffDays(soonDate.date!, today) === 1 ? "tomorrow" : `in ${diffDays(soonDate.date!, today)} days`}.`);
  if (openShopping) parts.push(`${words(openShopping)} thing${openShopping === 1 ? " is" : "s are"} on the shopping list.`);

  return { greeting: greetingFor(hour), summary: parts.join(" "), today: todayItems, priorities, upcoming, suggestion: suggest(snap, today, me, upcoming), suggestions: suggestAll(snap, today, upcoming, hour), openShopping };
}

function candidates(snap: Snapshot, today: string, upcoming: BriefItem[]): Suggestion[] {
  const open = snap.tasks.filter((t) => t.status === "open");
  const out: Suggestion[] = [];

  const bday = upcoming.find((i) => i.reminder?.kind === "birthday" && diffDays(i.date!, today) <= 21);
  if (bday) {
    const person = bday.reminder!.related_person ?? bday.title.replace(/'s birthday$/i, "");
    const planned = open.some((t) => t.related_person === person || new RegExp(`\\b${person}\\b`, "i").test(t.title) && /gift|present|party|cake/i.test(t.title));
    if (!planned) out.push({ id: `bday:${bday.reminder!.id}`, icon: "heart", text: `${bday.title} is ${diffDays(bday.date!, today)} days away and there's no gift plan yet.`, capture: `Get a present for ${person} by ${bday.date}` });
  }

  const soonUnassigned = open.filter((t) => !t.assignee_id && t.due_date && diffDays(t.due_date, today) <= 3);
  if (soonUnassigned.length >= 2) out.push({ id: "unassigned", icon: "person", text: `${words(soonUnassigned.length)} tasks due in the next few days don't have an owner. Worth splitting them up?`, href: "/our-home?view=open" });

  const groceries = snap.items.filter((i) => !i.purchased).length;
  if (groceries >= 8) out.push({ id: "shopping", icon: "cart", text: `The list is up to ${groceries} things. One trip this week would clear it.`, href: "/our-home?tab=shopping" });

  const ideas = snap.notes.filter((n) => n.kind === "date_idea" && n.status === "open");
  const dateSoon = upcoming.some((i) => /date/i.test(i.title));
  if (ideas.length && !dateSoon) out.push({ id: "date", icon: "heart", text: `You've saved ${ideas.length === 1 ? "a date idea" : `${ideas.length} date ideas`}. Pick one and put it on the calendar?`, href: "/us" });

  const restock = snap.items.filter((i) => i.recurring && i.purchased).length;
  if (restock >= 3) out.push({ id: "restock", icon: "repeat", text: `${words(restock)} of your usual items were checked off. Add them back for the next trip?`, href: "/brain?q=Make%20a%20shopping%20list" });
  return out;
}

function suggest(snap: Snapshot, today: string, me: string, upcoming: BriefItem[]): Suggestion | null {
  const out = candidates(snap, today, upcoming);
  if (!out.length) return null;
  // One suggestion at a time, and a different one on different days so it never nags.
  const day = Number(today.replace(/-/g, "")) + me.length;
  return out[day % out.length];
}

/**
  Up to three suggestions for Today, in a fixed order of usefulness, plus two that depend on the clock: dinner in the
  afternoon, and the weekend from Thursday on. Every one goes somewhere real (a screen, an answer in Ask, or a task
  shown back for a yes); none of them does anything by itself.
*/
function suggestAll(snap: Snapshot, today: string, upcoming: BriefItem[], hour: number): Suggestion[] {
  const out = candidates(snap, today, upcoming);
  const wd = new Date(`${today}T12:00:00Z`).getUTCDay();
  if (hour >= 14 && hour < 19) out.push({ id: "dinner", icon: "bread", text: "Not sure what's for dinner? A few easy ideas, and the shopping list in one tap.", href: "/brain?q=What%20should%20we%20have%20for%20dinner%3F" });
  if (wd === 4 || wd === 5 || (wd === 6 && hour < 12)) out.push({ id: "weekend", icon: "sun", text: "The weekend's coming. See what's on and find a free afternoon.", href: "/brain?q=Plan%20our%20weekend" });
  return out.slice(0, 3);
}

/** A neutral view of who's holding what. Counts, never a score: one task can be much bigger than another. */
export function responsibilities(snap: Snapshot) {
  const open = snap.tasks.filter((t) => t.status === "open");
  return {
    byMember: snap.members.map((m) => ({ member: m, count: open.filter((t) => t.assignee_id === m.user_id).length })),
    shared: open.filter((t) => !t.assignee_id).length,
    recurring: open.filter((t) => t.recurrence).length,
    total: open.length,
  };
}
