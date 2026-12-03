import type { CaptureItem, Recurrence, TaskCategory, Aisle, ListKind } from "../ai/schema";
import type { Destination, NoteKind, ReminderKind, Risk } from "../ai/route";

/** Row shapes, mirroring supabase/migrations. Dates are YYYY-MM-DD, times HH:MM(:SS). */

type Soft = { created_by: string | null; created_at: string; updated_at: string; deleted_at: string | null };

export type Household = { id: string; name: string; owner_id: string | null; max_members: number; timezone: string; created_at: string; updated_at: string };
export type Ink = "fern" | "walnut" | "slate" | "rose";
export type Member = { household_id: string; user_id: string; role: "owner" | "partner" | "member"; display_name: string; ink: Ink; joined_at: string };
export type Person = Soft & { id: string; household_id: string; name: string; kind: "child" | "adult" | "pet"; birthdate: string | null };
export type HouseholdPrefs = { household_id: string; auto_organize_low_risk: boolean; ai_uses_household_context: boolean; briefing: "off" | "daily" | "weekly" | "daily_weekly"; updated_at: string };
export type MemberPrefs = {
  household_id: string;
  user_id: string;
  notify: { reminders: boolean; assigned: boolean; partner_activity: boolean; briefing: boolean; deadlines?: boolean; calendar_changes?: boolean; date_nights?: boolean; email?: boolean };
  channels: { in_app: boolean; push: boolean; email: boolean };
  quiet_start: string | null;
  quiet_end: string | null;
  updated_at: string;
};

export type Task = Soft & {
  id: string;
  household_id: string;
  title: string;
  notes: string | null;
  category: TaskCategory;
  assignee_id: string | null;
  due_date: string | null;
  due_time: string | null;
  priority: "low" | "normal" | "high";
  recurrence: Recurrence | null;
  status: "open" | "done";
  completed_at: string | null;
  completed_by: string | null;
  related_person: string | null;
  estimated_cost: number | null;
  source_entry_id: string | null;
  project_id: string | null;
};

export type TaskComment = Soft & { id: string; household_id: string; task_id: string; body: string };

export type ShoppingList = Soft & { id: string; household_id: string; name: string; kind: ListKind; position: number };
export type ShoppingItem = Soft & {
  id: string;
  household_id: string;
  list_id: string;
  name: string;
  quantity: string | null;
  aisle: Aisle;
  notes: string | null;
  assignee_id: string | null;
  purchased: boolean;
  purchased_at: string | null;
  purchased_by: string | null;
  recurring: boolean;
  source_entry_id: string | null;
};

export type Reminder = Soft & {
  id: string;
  household_id: string;
  title: string;
  notes: string | null;
  kind: ReminderKind;
  remind_on: string;
  remind_time: string | null;
  recurrence: Recurrence | null;
  for_user_id: string | null;
  done: boolean;
  done_at: string | null;
  related_person: string | null;
  source_entry_id: string | null;
  end_time: string | null;
  location: string | null;
  amount: number | null;
  /** Minutes before the start (or 9:00 on the day for all-day items). Null = the default for the kind. */
  alerts: number[] | null;
  snoozed_until: string | null;
};

export type ProjectStatus = "idea" | "planning" | "active" | "paused" | "done";
export type Project = Soft & {
  id: string;
  household_id: string;
  title: string;
  status: ProjectStatus;
  budget: number | null;
  spent: number | null;
  target_date: string | null;
  notes: string | null;
  source_entry_id: string | null;
};

export type InfoKind = "appliance" | "warranty" | "contractor" | "instructions" | "product" | "document" | "other";
export type InfoItem = Soft & {
  id: string;
  household_id: string;
  kind: InfoKind;
  title: string;
  details: Record<string, string>;
  notes: string | null;
  expires_on: string | null;
  is_private: boolean;
  source_entry_id: string | null;
};

export type MaintenanceArea = "hvac" | "safety" | "water" | "appliance" | "seasonal" | "vehicle" | "inspection" | "exterior" | "other";
export type EveryUnit = "days" | "weeks" | "months" | "years";
export type Maintenance = Soft & {
  id: string;
  household_id: string;
  title: string;
  area: MaintenanceArea;
  every_n: number;
  every_unit: EveryUnit;
  last_done: string | null;
  next_due: string | null;
  assignee_id: string | null;
  notes: string | null;
  info_id: string | null;
  source_entry_id: string | null;
};
export type MaintenanceLog = Soft & { id: string; household_id: string; maintenance_id: string; done_on: string; done_by: string | null; note: string | null; cost: number | null };

export type FileRow = Soft & {
  id: string;
  household_id: string;
  entity: "project" | "info";
  entity_id: string;
  path: string;
  name: string;
  mime: string;
  size: number;
  is_private: boolean;
};

export type Briefing = Soft & { id: string; household_id: string; kind: "daily" | "weekly"; for_date: string; body: string; facts_hash: string; provider: string; model: string | null };

export type Note = Soft & {
  id: string;
  household_id: string;
  kind: NoteKind;
  title: string;
  body: string | null;
  on_date: string | null;
  is_private: boolean;
  status: "open" | "done";
  related_person: string | null;
  estimated_cost: number | null;
  source_entry_id: string | null;
};

export type BrainEntry = Soft & {
  id: string;
  household_id: string;
  input: string;
  interpretation: { summary?: string; items?: CaptureItem[]; fellBack?: boolean };
  provider: string;
  model: string | null;
  status: "review" | "applied" | "partial" | "dismissed";
};

export type AiAction = {
  id: string;
  household_id: string;
  entry_id: string;
  item_type: string;
  destination: Destination;
  proposal: CaptureItem;
  risk: Risk;
  status: "proposed" | "applied" | "dismissed" | "undone";
  target_id: string | null;
  decided_by: string | null;
  decided_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type Activity = { id: number | string; household_id: string; actor_id: string | null; verb: string; entity: string; entity_id: string | null; summary: string; created_at: string };
export type AppNotification = { id: string; household_id: string; user_id: string; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

export type Tables = {
  households: Household;
  household_members: Member;
  household_people: Person;
  household_preferences: HouseholdPrefs;
  household_member_preferences: MemberPrefs;
  tasks: Task;
  task_comments: TaskComment;
  shopping_lists: ShoppingList;
  shopping_items: ShoppingItem;
  reminders: Reminder;
  notes: Note;
  brain_entries: BrainEntry;
  ai_actions: AiAction;
  activity_log: Activity;
  notifications: AppNotification;
  projects: Project;
  info_items: InfoItem;
  maintenance: Maintenance;
  maintenance_log: MaintenanceLog;
  files: FileRow;
  briefings: Briefing;
};
export type TableName = keyof Tables;

/** Which columns identify a row. */
export const KEYS: Record<TableName, string[]> = {
  households: ["id"],
  household_members: ["household_id", "user_id"],
  household_people: ["id"],
  household_preferences: ["household_id"],
  household_member_preferences: ["household_id", "user_id"],
  tasks: ["id"],
  task_comments: ["id"],
  shopping_lists: ["id"],
  shopping_items: ["id"],
  reminders: ["id"],
  notes: ["id"],
  brain_entries: ["id"],
  ai_actions: ["id"],
  activity_log: ["id"],
  notifications: ["id"],
  projects: ["id"],
  info_items: ["id"],
  maintenance: ["id"],
  maintenance_log: ["id"],
  files: ["id"],
  briefings: ["id"],
};

export function keyOf(table: TableName, row: Record<string, unknown>): string {
  return KEYS[table].map((k) => String(row[k])).join("|");
}

export type Snapshot = {
  household: Household;
  members: Member[];
  people: Person[];
  prefs: HouseholdPrefs;
  memberPrefs: MemberPrefs | null;
  lists: ShoppingList[];
  items: ShoppingItem[];
  tasks: Task[];
  comments: TaskComment[];
  reminders: Reminder[];
  notes: Note[];
  entries: BrainEntry[];
  actions: AiAction[];
  activity: Activity[];
  notifications: AppNotification[];
  projects: Project[];
  info: InfoItem[];
  maintenance: Maintenance[];
  maintenanceLog: MaintenanceLog[];
  files: FileRow[];
  briefings: Briefing[];
};

/** Snapshot field for each live table (households/preferences are single rows). */
export const FIELD: Partial<Record<TableName, keyof Snapshot>> = {
  household_members: "members",
  household_people: "people",
  shopping_lists: "lists",
  shopping_items: "items",
  tasks: "tasks",
  task_comments: "comments",
  reminders: "reminders",
  notes: "notes",
  brain_entries: "entries",
  ai_actions: "actions",
  activity_log: "activity",
  notifications: "notifications",
  projects: "projects",
  info_items: "info",
  maintenance: "maintenance",
  maintenance_log: "maintenanceLog",
  files: "files",
  briefings: "briefings",
};

export type ChangeEvent = { table: TableName; type: "INSERT" | "UPDATE" | "DELETE"; row: Record<string, unknown> };
