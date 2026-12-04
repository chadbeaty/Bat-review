import { addDays, nowIn, weekdayOf } from "../dates";
import { withDefaults } from "./defaults";
import type { Tables, TableName } from "./types";

/*
  The demo household: realistic, clearly fictional, and generated relative to today so it always looks lived-in.
  It lives only in this browser (localStorage) and never touches the cloud database.
*/

export const DEMO_HOUSEHOLD = "00000000-0000-4000-8000-0000000d3e00";
export const DEMO_MAYA = "00000000-0000-4000-8000-00000000a1a1";
export const DEMO_THEO = "00000000-0000-4000-8000-00000000b2b2";
export const DEMO_TZ = "America/Chicago";

export type DemoDb = { [T in TableName]: Tables[T][] };

export function buildDemo(): DemoDb {
  const today = nowIn(DEMO_TZ).date;
  const h = DEMO_HOUSEHOLD;
  const M = DEMO_MAYA;
  const T = DEMO_THEO;
  const ago = (days: number, hours = 0) => new Date(Date.now() - days * 86_400_000 - hours * 3_600_000).toISOString();
  const nextDow = (dow: string) => {
    for (let i = 0; i < 7; i++) if (weekdayOf(addDays(today, i)) === dow) return addDays(today, i);
    return today;
  };
  const by = (u: string, days: number) => ({ created_by: u, created_at: ago(days), updated_at: ago(days) });

  const lists = [
    withDefaults("shopping_lists", { household_id: h, name: "Groceries", kind: "groceries", position: 0 }, M),
    withDefaults("shopping_lists", { household_id: h, name: "Household", kind: "household", position: 1 }, M),
    withDefaults("shopping_lists", { household_id: h, name: "Kids", kind: "kids", position: 2 }, M),
    withDefaults("shopping_lists", { household_id: h, name: "Other", kind: "other", position: 3 }, M),
  ];
  const [groceries, household, kids] = lists;
  const shop = (list: string, name: string, aisle: Tables["shopping_items"]["aisle"], who: string, days: number, extra: Partial<Tables["shopping_items"]> = {}) =>
    withDefaults("shopping_items", { household_id: h, list_id: list, name, aisle, ...by(who, days), ...extra }, who);

  const entry1 = crypto.randomUUID();
  const entry2 = crypto.randomUUID();
  const officeId = crypto.randomUUID();
  const furnaceInfoId = crypto.randomUUID();
  const task = (title: string, who: string, days: number, extra: Partial<Tables["tasks"]> = {}) =>
    withDefaults("tasks", { household_id: h, title, ...by(who, days), ...extra }, who);

  const tasks = [
    task("Call the pediatrician about Sol's checkup", M, 2, { category: "kids", assignee_id: M, due_date: today, priority: "high", related_person: "Sol" }),
    task("Pick up the dry cleaning", T, 1, { category: "errands", assignee_id: T, due_date: today, due_time: "17:30" }),
    task("Renew the car registration", T, 4, { category: "administrative", due_date: addDays(today, 9), priority: "high" }),
    task("Sign Iris's field trip form", M, 1, { category: "kids", due_date: addDays(today, 2), related_person: "Iris" }),
    task("Book a sitter for Saturday", M, 0, { category: "kids", due_date: addDays(today, 1) }),
    task("Take out recycling", T, 20, { category: "household", assignee_id: T, due_date: nextDow("TH"), recurrence: { freq: "weekly", interval: 1, weekdays: ["TH"] } }),
    task("Clean out the fridge", T, 3, { category: "cleaning" }),
    task("Buy shelving for the office", T, 4, { category: "household", project_id: officeId, estimated_cost: 180 }),
    task("Pick a paint color", M, 4, { category: "household", project_id: officeId, assignee_id: M, due_date: addDays(today, 5) }),
    task("Return the library books", M, 5, { category: "errands", status: "done", completed_at: ago(0, 3), completed_by: T, assignee_id: T }),
  ];

  const items = [
    shop(groceries.id, "Milk", "dairy", M, 0, { quantity: "2 gallons", recurring: true }),
    shop(groceries.id, "Eggs", "dairy", T, 0, { recurring: true }),
    shop(groceries.id, "Bananas", "produce", M, 0, { recurring: true }),
    shop(groceries.id, "Diapers", "baby", M, 1, { notes: "Size 5", source_entry_id: entry1 }),
    shop(groceries.id, "Sourdough", "bakery", T, 1),
    shop(groceries.id, "Greek yogurt", "dairy", M, 2, { purchased: true, purchased_at: ago(0, 20), purchased_by: T }),
    shop(household.id, "Laundry detergent", "household", M, 1, { source_entry_id: entry1 }),
    shop(household.id, "Dishwasher pods", "household", T, 4),
    shop(kids.id, "Rain boots for Iris", "other", M, 3, { notes: "Size 13" }),
  ];

  const reminder = (title: string, who: string, remind_on: string, extra: Partial<Tables["reminders"]> = {}) =>
    withDefaults("reminders", { household_id: h, title, remind_on, ...by(who, 7), ...extra }, who);
  const reminders = [
    reminder("Soccer practice", M, nextDow("TU"), { kind: "event", remind_time: "17:30", recurrence: { freq: "weekly", interval: 1, weekdays: ["TU"] }, related_person: "Iris" }),
    reminder("Sol's pediatrician checkup", M, addDays(today, 6), { kind: "appointment", remind_time: "09:30", related_person: "Sol" }),
    reminder("Iris's birthday", T, addDays(today, 12), { kind: "birthday", recurrence: { freq: "yearly", interval: 1 }, related_person: "Iris" }),
    reminder("Our anniversary", M, addDays(today, 31), { kind: "anniversary", recurrence: { freq: "yearly", interval: 1 } }),
    reminder("Water bill", T, addDays(today, 4), { kind: "bill", amount: 84, recurrence: { freq: "monthly", interval: 1 } }),
    reminder("Internet bill", M, addDays(today, 11), { kind: "bill", amount: 65, recurrence: { freq: "monthly", interval: 1 } }),
    reminder("Car insurance renewal", T, addDays(today, 24), { kind: "renewal", amount: 612, notes: "Compare quotes before it renews." }),
    reminder("Trash night", T, today, { kind: "general", remind_time: "20:00", recurrence: { freq: "weekly", interval: 1, weekdays: [weekdayOf(today)] } }),
    reminder("Parent-teacher conference", M, nextDow("TH"), { kind: "school", remind_time: "17:00", end_time: "17:30", location: "Room 104", related_person: "Iris" }),
    reminder("Theo's team dinner", T, nextDow("TH"), { kind: "event", remind_time: "17:15", end_time: "19:00", for_user_id: T }),
    reminder("Book club", M, addDays(today, 1), { kind: "event", remind_time: "19:00", end_time: "21:00", for_user_id: M, recurrence: { freq: "monthly", interval: 1, weekdays: [weekdayOf(addDays(today, 1))], setpos: Math.min(4, Math.ceil(Number(addDays(today, 1).slice(8)) / 7)) } }),
  ];

  const note = (kind: Tables["notes"]["kind"], title: string, who: string, extra: Partial<Tables["notes"]> = {}) =>
    withDefaults("notes", { household_id: h, kind, title, ...by(who, 5), ...extra }, who);
  const notes = [
    note("date_idea", "Try the new ramen place on Division", T, { body: "Theo heard it's quiet on weeknights." }),
    note("date_idea", "Movie night at home after bedtime", M),
    note("goal", "A long weekend away, just us, before summer", M),
    note("family_activity", "Take the kids to the botanic garden lights", T, { on_date: nextDow("SA") }),
    note("note", "Anniversary idea: the cabin we stayed at in 2019", M, { is_private: true }),
  ];

  const entries = [
    withDefaults("brain_entries", {
      id: entry1, household_id: h, input: "We're almost out of diapers and detergent.", status: "applied",
      interpretation: { summary: "2 things for the list." }, ...by(M, 1),
    }, M),
    withDefaults("brain_entries", {
      id: entry2, household_id: h, input: "The furnace filter needs changing.", status: "applied",
      interpretation: { summary: "A maintenance item." }, ...by(M, 6),
    }, M),
  ];
  const actions = [
    withDefaults("ai_actions", { household_id: h, entry_id: entry1, item_type: "shopping_item", destination: "shopping_items", status: "applied", target_id: items[3].id, decided_by: M, decided_at: ago(1),
      proposal: { type: "shopping_item", title: "Diapers", aisle: "baby", list: "groceries", priority: "normal", needs: [], confidence: 0.9 } }, M),
    withDefaults("ai_actions", { household_id: h, entry_id: entry1, item_type: "shopping_item", destination: "shopping_items", status: "applied", target_id: items[6].id, decided_by: M, decided_at: ago(1),
      proposal: { type: "shopping_item", title: "Laundry detergent", aisle: "household", list: "household", priority: "normal", needs: [], confidence: 0.9 } }, M),
    withDefaults("ai_actions", { household_id: h, entry_id: entry2, item_type: "maintenance", destination: "tasks", status: "applied", target_id: tasks[2].id, decided_by: M, decided_at: ago(6),
      proposal: { type: "maintenance", title: "Change the furnace filter", priority: "normal", needs: [], confidence: 0.85, recurrence: { freq: "monthly", interval: 3 } } }, M),
  ];

  const upkeep = (title: string, area: Tables["maintenance"]["area"], every_n: number, every_unit: Tables["maintenance"]["every_unit"], last_done: string | null, next_due: string | null, extra: Partial<Tables["maintenance"]> = {}) =>
    withDefaults("maintenance", { household_id: h, title, area, every_n, every_unit, last_done, next_due, ...by(M, 60), ...extra }, M);
  const maintenance = [
    upkeep("Change the furnace filter", "hvac", 3, "months", addDays(today, -92), addDays(today, -1), { source_entry_id: entry2, info_id: furnaceInfoId, notes: "16x25x1, pleated." }),
    upkeep("Test smoke and CO alarms", "safety", 1, "months", addDays(today, -26), addDays(today, 4), { assignee_id: T }),
    upkeep("Clean the gutters", "exterior", 6, "months", addDays(today, -170), addDays(today, 13)),
    upkeep("Flush the water heater", "water", 1, "years", addDays(today, -300), addDays(today, 65), { assignee_id: T }),
  ];
  const maintenanceLog = [
    withDefaults("maintenance_log", { household_id: h, maintenance_id: maintenance[0].id, done_on: addDays(today, -92), done_by: T, ...by(T, 92) }, T),
    withDefaults("maintenance_log", { household_id: h, maintenance_id: maintenance[1].id, done_on: addDays(today, -26), done_by: T, note: "Hallway one chirps, battery soon.", ...by(T, 26) }, T),
  ];
  actions[2] = { ...actions[2], destination: "maintenance", target_id: maintenance[0].id };

  const projects = [
    withDefaults("projects", { id: officeId, household_id: h, title: "Turn the guest room into an office", status: "active", budget: 900, spent: 240, target_date: addDays(today, 45), notes: "Need a desk, shelves and better light.", ...by(M, 20) }, M),
    withDefaults("projects", { household_id: h, title: "Organize the garage", status: "idea", notes: "Pegboard for tools, bins for the kids' outdoor stuff.", ...by(T, 8) }, T),
  ];

  const info = [
    withDefaults("info_items", { id: furnaceInfoId, household_id: h, kind: "appliance", title: "Furnace", details: { Brand: "Trane", Model: "TUH1B080A9421", "Filter size": "16x25x1", Installed: "2019" }, ...by(M, 60) }, M),
    withDefaults("info_items", { household_id: h, kind: "contractor", title: "Plumber: Reyes Plumbing", details: { Phone: "(312) 555-0148", "Last visit": "Kitchen sink, spring" }, notes: "Ask for Luis.", ...by(T, 40) }, T),
    withDefaults("info_items", { household_id: h, kind: "warranty", title: "Dishwasher warranty", details: { Store: "Appliance outlet", "Receipt #": "48213" }, expires_on: addDays(today, 70), ...by(M, 30) }, M),
    withDefaults("info_items", { household_id: h, kind: "instructions", title: "Guest wifi", details: { Network: "OkaforReyes-Guest", Password: "lemon-tree-42" }, ...by(T, 50) }, T),
  ];

  let n = 0;
  const act = (actor: string, verb: string, entity: TableName, summary: string, hoursAgo: number) =>
    ({ id: `demo-${n++}`, household_id: h, actor_id: actor, verb, entity, entity_id: null, summary, created_at: ago(0, hoursAgo) });
  const activity = [
    act(T, "completed", "tasks", "Return the library books", 3),
    act(M, "added", "tasks", "Book a sitter for Saturday", 5),
    act(T, "completed", "shopping_items", "Greek yogurt", 20),
    act(M, "added", "shopping_items", "Diapers", 26),
    act(T, "added", "tasks", "Pick up the dry cleaning", 28),
  ];

  return {
    households: [{ id: h, name: "The Okafor-Reyes home", owner_id: M, max_members: 2, timezone: DEMO_TZ, created_at: ago(90), updated_at: ago(90) }],
    household_members: [
      { household_id: h, user_id: M, role: "owner", display_name: "Maya", ink: "fern", joined_at: ago(90) },
      { household_id: h, user_id: T, role: "partner", display_name: "Theo", ink: "walnut", joined_at: ago(89) },
    ],
    household_people: [
      withDefaults("household_people", { household_id: h, name: "Iris", kind: "child", birthdate: `${Number(today.slice(0, 4)) - 6}${addDays(today, 12).slice(4)}` }, M),
      withDefaults("household_people", { household_id: h, name: "Sol", kind: "child", birthdate: `${Number(today.slice(0, 4)) - 3}-04-18` }, M),
    ],
    household_preferences: [{ household_id: h, auto_organize_low_risk: false, ai_uses_household_context: true, briefing: "daily", updated_at: ago(90) }],
    household_member_preferences: [M, T].map((u) => withDefaults("household_member_preferences", { household_id: h, user_id: u }, u)),
    tasks,
    task_comments: [
      withDefaults("task_comments", { household_id: h, task_id: tasks[3].id, body: "The renewal notice is in the kitchen drawer.", ...by(M, 3) }, M),
      withDefaults("task_comments", { household_id: h, task_id: tasks[3].id, body: "Got it, I'll do it online this weekend.", ...by(T, 2) }, T),
    ],
    shopping_lists: lists,
    shopping_items: items,
    reminders,
    notes,
    brain_entries: entries,
    ai_actions: actions,
    activity_log: activity,
    notifications: [
      { id: crypto.randomUUID(), household_id: h, user_id: T, kind: "assigned", title: "Maya handed you: Take out recycling", body: null, link: "/our-home", read_at: null, created_at: ago(0, 30) },
    ],
    projects,
    info_items: info,
    maintenance,
    maintenance_log: maintenanceLog,
    files: [],
    briefings: [],
  };
}
