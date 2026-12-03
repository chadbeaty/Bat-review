import { calendarBetween, findConflicts, freeEvenings, type CalItem, type Conflict } from "./calendar";
import { addDays, type IsoDate } from "./dates";
import type { Maintenance, Reminder, Snapshot, Task } from "./data/types";

/*
  The week ahead, as plain facts: what's on each day, what clashes, what nobody owns yet, what's due, and which
  evenings are free for both of you. The Plan the week page shows it; the weekly briefing is written from it.
*/

export type WeekPlan = {
  from: IsoDate;
  to: IsoDate;
  days: { date: IsoDate; items: CalItem[] }[];
  conflicts: Conflict[];
  unassigned: Task[];
  overdue: Task[];
  money: { r: Reminder; on: IsoDate }[];
  upkeep: Maintenance[];
  shopping: number;
  freeEvenings: IsoDate[];
  load: { name: string; tasks: number; events: number }[];
};

export function planWeek(snap: Snapshot, from: IsoDate): WeekPlan {
  const to = addDays(from, 6);
  const items = calendarBetween(snap, from, to);
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((date) => ({ date, items: items.filter((x) => x.date === date) }));
  const open = snap.tasks.filter((t) => t.status === "open" && !t.deleted_at);
  const unassigned = open.filter((t) => !t.assignee_id && (!t.due_date || t.due_date <= to)).sort((a, b) => (a.due_date ?? "9").localeCompare(b.due_date ?? "9")).slice(0, 12);
  const overdue = open.filter((t) => t.due_date && t.due_date < from);
  const money = items
    .filter((i) => i.source === "reminder" && ["bill", "deadline", "renewal"].includes(i.kind))
    .map((i) => ({ r: snap.reminders.find((r) => r.id === i.id)!, on: i.date }))
    .filter((x) => x.r);
  // Unpaid bills from before this week stay visible.
  for (const r of snap.reminders) {
    if (["bill", "deadline", "renewal"].includes(r.kind) && !r.done && !r.deleted_at && r.remind_on < from) money.unshift({ r, on: r.remind_on });
  }
  const upkeep = (snap.maintenance ?? []).filter((m) => m.next_due && m.next_due <= to).sort((a, b) => a.next_due!.localeCompare(b.next_due!));
  const load = snap.members.map((m) => ({
    name: m.display_name,
    tasks: open.filter((t) => t.assignee_id === m.user_id && (!t.due_date || t.due_date <= to)).length,
    events: items.filter((i) => i.source === "reminder" && i.who === m.user_id).length,
  }));
  return {
    from,
    to,
    days,
    conflicts: findConflicts(items),
    unassigned,
    overdue,
    money,
    upkeep,
    shopping: snap.items.filter((i) => !i.purchased && !i.deleted_at).length,
    freeEvenings: freeEvenings(items, from, 7),
    load,
  };
}
