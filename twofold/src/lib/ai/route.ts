import type { CaptureItem, ItemType } from "./schema";

/*
  Where each recognized item lives, and whether it can be filed without asking. Decided by app code, never by the
  model, so a clever prompt can't talk TwoFold into skipping a confirmation.
*/

export type Destination = "tasks" | "shopping_items" | "reminders" | "notes" | "maintenance" | "projects" | "info_items";
export type NoteKind =
  | "note" | "reference" | "appointment" | "event" | "project" | "maintenance" | "bill"
  | "birthday" | "anniversary" | "date_idea" | "goal" | "family_activity" | "bucket";
export type ReminderKind = "general" | "birthday" | "anniversary" | "appointment" | "bill" | "deadline" | "event" | "renewal" | "school" | "activity";

export function destinationFor(item: CaptureItem): Destination {
  const dated = Boolean(item.due_date);
  switch (item.type) {
    case "shopping_item":
      return "shopping_items";
    case "task":
      return "tasks";
    case "maintenance":
      return "maintenance";
    case "reminder":
      return "reminders";
    case "appointment":
    case "calendar_event":
      return dated ? "reminders" : "tasks";
    case "bill":
      return dated ? "reminders" : "tasks";
    case "birthday":
    case "anniversary":
      return dated && item.recurrence ? "reminders" : "notes";
    case "household_project":
      return "projects";
    case "reference":
      return "info_items";
    case "date_idea":
    case "shared_goal":
    case "family_activity":
    case "note":
      return "notes";
  }
}

export const NOTE_KIND: Partial<Record<ItemType, NoteKind>> = {
  household_project: "project",
  date_idea: "date_idea",
  shared_goal: "goal",
  family_activity: "family_activity",
  note: "note",
  reference: "reference",
  birthday: "birthday",
  anniversary: "anniversary",
  appointment: "appointment",
  calendar_event: "event",
  bill: "bill",
  maintenance: "maintenance",
};

export const REMINDER_KIND: Partial<Record<ItemType, ReminderKind>> = {
  reminder: "general",
  birthday: "birthday",
  anniversary: "anniversary",
  appointment: "appointment",
  calendar_event: "event",
  bill: "bill",
};

export type Risk = "low" | "confirm";

/** Items that touch money, the shared schedule or the partner's plate always wait for a person to say yes. */
export function riskFor(item: CaptureItem): { risk: Risk; reason: string | null } {
  if (item.type === "bill") return { risk: "confirm", reason: "Money involved" };
  if (item.estimated_cost && item.estimated_cost > 0) return { risk: "confirm", reason: "Money involved" };
  if (item.type === "appointment" || item.type === "calendar_event") return { risk: "confirm", reason: "Goes on the shared schedule" };
  if (item.owner === "partner") return { risk: "confirm", reason: "Hands this to your partner" };
  if (item.needs.length > 0) return { risk: "confirm", reason: "Needs a detail from you" };
  return { risk: "low", reason: null };
}

export const TYPE_LABEL: Record<ItemType, string> = {
  task: "Task",
  shopping_item: "Shopping",
  reminder: "Reminder",
  appointment: "Appointment",
  calendar_event: "Event",
  household_project: "Project",
  maintenance: "Maintenance",
  bill: "Bill or deadline",
  birthday: "Birthday",
  anniversary: "Anniversary",
  date_idea: "Date idea",
  shared_goal: "Shared goal",
  family_activity: "Family plan",
  note: "Note",
  reference: "Keep for reference",
};

export const DESTINATION_LABEL: Record<Destination, string> = {
  tasks: "Our Home · Tasks",
  shopping_items: "Our Home · Shopping",
  reminders: "Our Time",
  notes: "Kept in the Brain",
  maintenance: "Our Home · Upkeep",
  projects: "Our Home · Projects",
  info_items: "Our Home · Info",
};

/** Notes that belong in the relationship space rather than the household one. */
export const US_KINDS: NoteKind[] = ["date_idea", "anniversary", "goal", "bucket", "birthday"];
