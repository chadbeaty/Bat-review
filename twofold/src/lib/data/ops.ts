import { listForAisle } from "../ai/lexicon";
import { destinationFor, NOTE_KIND, REMINDER_KIND, type Destination } from "../ai/route";
import type { CaptureItem } from "../ai/schema";
import type { Recurrence } from "../ai/schema";
import { addEvery, nextWithin, type EveryUnit } from "../dates";
import type { Maintenance, MaintenanceLog, Member, Reminder, ShoppingList, Task, Tables } from "./types";

/*
  Household rules that don't need AI: turning an approved Brain proposal into a real row, rolling recurring tasks
  and reminders forward, restocking the usual groceries. Shared by the demo and cloud stores.
*/

export type ProposalContext = { householdId: string; me: Member; partner: Member | null; lists: ShoppingList[]; entryId: string };

export function ownerId(owner: string | null | undefined, ctx: Pick<ProposalContext, "me" | "partner">): string | null {
  if (!owner) return null;
  const o = owner.trim().toLowerCase();
  if (o === "me") return ctx.me.user_id;
  if (o === "partner") return ctx.partner?.user_id ?? null;
  if (ctx.me.display_name.toLowerCase() === o) return ctx.me.user_id;
  if (ctx.partner && ctx.partner.display_name.toLowerCase() === o) return ctx.partner.user_id;
  return null;
}

type Built =
  | { table: "tasks"; row: Partial<Tables["tasks"]> }
  | { table: "shopping_items"; row: Partial<Tables["shopping_items"]> }
  | { table: "reminders"; row: Partial<Tables["reminders"]> }
  | { table: "notes"; row: Partial<Tables["notes"]> }
  | { table: "maintenance"; row: Partial<Tables["maintenance"]> }
  | { table: "projects"; row: Partial<Tables["projects"]> }
  | { table: "info_items"; row: Partial<Tables["info_items"]> };

/** "Every 3 months" as the upkeep table stores it. */
export function everyFrom(r: Recurrence | null | undefined): { every_n: number; every_unit: EveryUnit } {
  if (!r) return { every_n: 12, every_unit: "months" };
  const n = Math.max(1, r.interval ?? 1);
  const unit: EveryUnit = r.freq === "daily" ? "days" : r.freq === "weekly" ? "weeks" : r.freq === "monthly" ? "months" : "years";
  return { every_n: n, every_unit: unit };
}

export function reminderKindFor(item: CaptureItem): Tables["reminders"]["kind"] {
  if (item.type === "bill") return /\brenew/i.test(item.title) ? "renewal" : item.category === "administrative" ? "deadline" : "bill";
  if (item.type === "calendar_event" && item.category === "kids" && /\b(school|class|lesson|practice|recital|game|camp)\b/i.test(item.title)) {
    return /\bschool\b/i.test(item.title) ? "school" : "activity";
  }
  return REMINDER_KIND[item.type] ?? "general";
}

export function buildFromProposal(item: CaptureItem, ctx: ProposalContext, destination: Destination = destinationFor(item)): Built {
  const id = crypto.randomUUID();
  const common = { id, household_id: ctx.householdId, source_entry_id: ctx.entryId };
  const who = ownerId(item.owner, ctx);
  switch (destination) {
    case "shopping_items": {
      const kind = item.list ?? listForAisle(item.aisle ?? "other");
      const list = ctx.lists.find((l) => l.kind === kind) ?? ctx.lists.find((l) => l.kind === "groceries") ?? ctx.lists[0];
      return { table: "shopping_items", row: { ...common, list_id: list?.id, name: item.title, quantity: item.quantity ?? null, aisle: item.aisle ?? "other", assignee_id: who, notes: item.description ?? null } };
    }
    case "reminders":
      return {
        table: "reminders",
        row: {
          ...common,
          title: item.title,
          kind: reminderKindFor(item),
          remind_on: item.due_date!,
          remind_time: item.due_time ?? null,
          end_time: item.due_time && item.end_time && item.end_time > item.due_time ? item.end_time : null,
          location: item.location ?? null,
          amount: item.type === "bill" ? (item.estimated_cost ?? null) : null,
          recurrence: item.recurrence ?? null,
          for_user_id: who,
          related_person: item.related_person ?? null,
          notes: item.description ?? null,
        },
      };
    case "maintenance":
      return {
        table: "maintenance",
        row: { ...common, title: item.title, ...everyFrom(item.recurrence), next_due: item.due_date ?? null, assignee_id: who, notes: item.description ?? null },
      };
    case "projects":
      return {
        table: "projects",
        row: { ...common, title: item.title, notes: item.description ?? null, target_date: item.due_date ?? null, budget: item.estimated_cost ?? null },
      };
    case "info_items":
      return {
        table: "info_items",
        row: { ...common, kind: "other", title: item.title, notes: item.description ?? null, details: {} },
      };
    case "notes":
      return {
        table: "notes",
        row: {
          ...common,
          kind: NOTE_KIND[item.type] ?? "note",
          title: item.title,
          body: item.description ?? null,
          on_date: item.due_date ?? null,
          related_person: item.related_person ?? null,
          estimated_cost: item.estimated_cost ?? null,
        },
      };
    case "tasks":
    default: {
      const fallback = item.type === "bill" ? "financial" : item.type === "appointment" ? "administrative" : "household";
      return {
        table: "tasks",
        row: {
          ...common,
          title: item.title,
          notes: item.description ?? null,
          category: item.category ?? fallback,
          assignee_id: who,
          due_date: item.due_date ?? null,
          due_time: item.due_time ?? null,
          priority: item.priority ?? "normal",
          recurrence: item.recurrence ?? null,
          related_person: item.related_person ?? null,
          estimated_cost: item.estimated_cost ?? null,
        },
      };
    }
  }
}

/** The date a recurring item comes back on, always after today; null once the series has ended. */
export function rollForward(from: string, recurrence: NonNullable<Task["recurrence"]>, today: string): string | null {
  let d = nextWithin(from, recurrence);
  for (let i = 0; i < 1000 && d && d <= today; i++) d = nextWithin(d, recurrence);
  return d;
}

/** Completing a task. A recurring task also schedules its next turn (same owner, details and schedule). */
export function completeTask(task: Task, me: string, today: string): { patch: Partial<Task>; next: Partial<Task> | null } {
  const patch: Partial<Task> = { status: "done", completed_at: new Date().toISOString(), completed_by: me };
  if (!task.recurrence) return { patch, next: null };
  const due = rollForward(task.due_date ?? today, task.recurrence, today);
  if (!due) return { patch, next: null };
  const { title, notes, category, assignee_id, due_time, priority, recurrence, related_person, estimated_cost, household_id, project_id } = task;
  return { patch, next: { id: crypto.randomUUID(), household_id, title, notes, category, assignee_id, due_date: due, due_time, priority, recurrence, related_person, estimated_cost, project_id } };
}

/**
  Dismissing a reminder (or marking a bill paid): one-off ones are done; recurring ones move to their next date, once,
  however many were missed, so nothing piles up. A finished series is done.
*/
export function completeReminder(r: Reminder, today: string): Partial<Reminder> {
  const done = { done: true, done_at: new Date().toISOString(), snoozed_until: null };
  if (!r.recurrence) return done;
  // Roll from its own date (so the 15th stays the 15th), past today.
  const next = rollForward(r.remind_on, r.recurrence, today);
  return next ? { remind_on: next, snoozed_until: null } : done;
}

/** Snoozing moves the alert, not the event. */
export function snoozeReminder(minutes: number, now = new Date()): Partial<Reminder> {
  return { snoozed_until: new Date(now.getTime() + minutes * 60_000).toISOString() };
}

/** Marking upkeep done: log it, and schedule the next one from the day it was actually done. */
export function completeMaintenance(m: Maintenance, me: string, doneOn: string, extra: { note?: string | null; cost?: number | null } = {}): { patch: Partial<Maintenance>; log: Partial<MaintenanceLog> } {
  return {
    patch: { last_done: doneOn, next_due: addEvery(doneOn, m.every_n, m.every_unit) },
    log: { id: crypto.randomUUID(), household_id: m.household_id, maintenance_id: m.id, done_on: doneOn, done_by: me, note: extra.note ?? null, cost: extra.cost ?? null },
  };
}

/** Starter upkeep most homes need, offered on an empty Upkeep tab. Intervals are common guidance, not rules. */
export const UPKEEP_STARTERS: { title: string; area: Maintenance["area"]; every_n: number; every_unit: EveryUnit; note: string }[] = [
  { title: "Change the furnace filter", area: "hvac", every_n: 3, every_unit: "months", note: "Check the size printed on the old filter." },
  { title: "Test smoke and CO alarms", area: "safety", every_n: 1, every_unit: "months", note: "Press and hold the test button on each one." },
  { title: "Replace smoke alarm batteries", area: "safety", every_n: 1, every_unit: "years", note: "" },
  { title: "Flush the water heater", area: "water", every_n: 1, every_unit: "years", note: "" },
  { title: "Clean the dryer vent", area: "appliance", every_n: 1, every_unit: "years", note: "" },
  { title: "Clean the gutters", area: "exterior", every_n: 6, every_unit: "months", note: "Spring and fall." },
  { title: "Service the AC", area: "hvac", every_n: 1, every_unit: "years", note: "Before the first hot week." },
  { title: "Replace the fridge water filter", area: "appliance", every_n: 6, every_unit: "months", note: "" },
  { title: "Rotate the car tires", area: "vehicle", every_n: 6, every_unit: "months", note: "" },
  { title: "Check the fire extinguisher", area: "safety", every_n: 1, every_unit: "years", note: "The needle should be in the green." },
];
