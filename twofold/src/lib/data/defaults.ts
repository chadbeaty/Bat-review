import type { TableName, Tables } from "./types";

/** Fills a new row with the same defaults the database applies, so optimistic rows look exactly like saved ones. */
export function withDefaults<T extends TableName>(table: T, row: Partial<Tables[T]> & Record<string, unknown>, userId: string): Tables[T] {
  const now = new Date().toISOString();
  const soft = { created_by: userId, created_at: now, updated_at: now, deleted_at: null };
  const id = (row.id as string | undefined) ?? crypto.randomUUID();
  const base: Record<TableName, Record<string, unknown>> = {
    households: { id, max_members: 2, timezone: "America/Chicago", owner_id: userId, created_at: now, updated_at: now },
    household_members: { role: "partner", ink: "fern", joined_at: now },
    household_people: { id, kind: "child", birthdate: null, ...soft },
    household_preferences: { auto_organize_low_risk: false, ai_uses_household_context: true, briefing: "daily", updated_at: now },
    household_member_preferences: {
      notify: { reminders: true, assigned: true, partner_activity: false, briefing: true },
      channels: { in_app: true, push: false, email: false },
      quiet_start: "21:30",
      quiet_end: "07:00",
      updated_at: now,
    },
    tasks: {
      id, notes: null, category: "household", assignee_id: null, due_date: null, due_time: null, priority: "normal", recurrence: null,
      status: "open", completed_at: null, completed_by: null, related_person: null, estimated_cost: null, source_entry_id: null, project_id: null, ...soft,
    },
    task_comments: { id, ...soft },
    shopping_lists: { id, kind: "other", position: 0, ...soft },
    shopping_items: {
      id, quantity: null, aisle: "other", notes: null, assignee_id: null, purchased: false, purchased_at: null, purchased_by: null,
      recurring: false, source_entry_id: null, ...soft,
    },
    reminders: {
      id, notes: null, kind: "general", remind_time: null, recurrence: null, for_user_id: null, done: false, done_at: null,
      related_person: null, source_entry_id: null, end_time: null, location: null, amount: null, alerts: null, snoozed_until: null, ...soft,
    },
    notes: { id, kind: "note", body: null, on_date: null, is_private: false, status: "open", related_person: null, estimated_cost: null, source_entry_id: null, ...soft },
    brain_entries: { id, interpretation: {}, provider: "local", model: null, status: "review", ...soft },
    ai_actions: { id, risk: "low", status: "proposed", target_id: null, decided_by: null, decided_at: null, created_by: userId, created_at: now, updated_at: now },
    activity_log: { id: id, actor_id: userId, entity_id: null, created_at: now },
    notifications: { id, body: null, link: null, read_at: null, created_at: now },
    projects: { id, status: "planning", budget: null, spent: null, target_date: null, notes: null, source_entry_id: null, ...soft },
    info_items: { id, kind: "other", details: {}, notes: null, expires_on: null, is_private: false, source_entry_id: null, ...soft },
    maintenance: { id, area: "other", every_n: 3, every_unit: "months", last_done: null, next_due: null, assignee_id: null, notes: null, info_id: null, source_entry_id: null, ...soft },
    maintenance_log: { id, done_by: userId, note: null, cost: null, ...soft },
    files: { id, is_private: false, ...soft },
    briefings: { id, provider: "local", model: null, ...soft },
  };
  return { ...base[table], ...row } as Tables[T];
}
