import { listForAisle } from "../ai/lexicon";
import { destinationFor, NOTE_KIND, REMINDER_KIND, type Destination } from "../ai/route";
import type { CaptureItem } from "../ai/schema";
import { nextOccurrence } from "../dates";
import type { Member, Reminder, ShoppingList, Task, Tables } from "./types";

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
  | { table: "notes"; row: Partial<Tables["notes"]> };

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
          kind: REMINDER_KIND[item.type] ?? "general",
          remind_on: item.due_date!,
          remind_time: item.due_time ?? null,
          recurrence: item.recurrence ?? null,
          for_user_id: who,
          related_person: item.related_person ?? null,
          notes: item.description ?? null,
        },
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

/** The date a recurring item comes back on, always after today. */
export function rollForward(from: string, recurrence: NonNullable<Task["recurrence"]>, today: string): string {
  let d = nextOccurrence(from, recurrence);
  for (let i = 0; i < 1000 && d <= today; i++) d = nextOccurrence(d, recurrence);
  return d;
}

/** Completing a task. A recurring task also schedules its next turn (same owner, details and schedule). */
export function completeTask(task: Task, me: string, today: string): { patch: Partial<Task>; next: Partial<Task> | null } {
  const patch: Partial<Task> = { status: "done", completed_at: new Date().toISOString(), completed_by: me };
  if (!task.recurrence) return { patch, next: null };
  const due = rollForward(task.due_date ?? today, task.recurrence, today);
  const { title, notes, category, assignee_id, due_time, priority, recurrence, related_person, estimated_cost, household_id } = task;
  return { patch, next: { id: crypto.randomUUID(), household_id, title, notes, category, assignee_id, due_date: due, due_time, priority, recurrence, related_person, estimated_cost } };
}

/** Dismissing a reminder: one-off ones are done; recurring ones move to their next date. */
export function completeReminder(r: Reminder, today: string): Partial<Reminder> {
  if (!r.recurrence) return { done: true, done_at: new Date().toISOString() };
  return { remind_on: rollForward(r.remind_on < today ? today : r.remind_on, r.recurrence, today) };
}
