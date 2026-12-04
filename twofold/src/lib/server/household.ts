import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Household, HouseholdPrefs, Snapshot } from "../data/types";

/*
  The slice of a household that server jobs need (briefings, the calendar feed, notifications), read under whatever
  client is passed: the signed-in user's session (RLS applies) or the notification job's service client.
*/
export type ServerHousehold = { household: Household; prefs: HouseholdPrefs | null; snap: Snapshot };

export async function loadHousehold(sb: SupabaseClient, hid: string): Promise<ServerHousehold | null> {
  const recent = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const [household, members, people, prefs, reminders, tasks, maintenance, items] = await Promise.all([
    sb.from("households").select("*").eq("id", hid).maybeSingle(),
    sb.from("household_members").select("*").eq("household_id", hid),
    sb.from("household_people").select("*").eq("household_id", hid).is("deleted_at", null),
    sb.from("household_preferences").select("*").eq("household_id", hid).maybeSingle(),
    sb.from("reminders").select("*").eq("household_id", hid).is("deleted_at", null).eq("done", false),
    sb.from("tasks").select("*").eq("household_id", hid).is("deleted_at", null).eq("status", "open"),
    sb.from("maintenance").select("*").eq("household_id", hid).is("deleted_at", null),
    sb.from("shopping_items").select("id, purchased, deleted_at").eq("household_id", hid).is("deleted_at", null).or(`purchased.eq.false,purchased_at.gt.${recent}`),
  ]);
  if (!household.data) return null;
  const snap = {
    household: household.data,
    members: members.data ?? [],
    people: people.data ?? [],
    prefs: prefs.data,
    memberPrefs: null,
    lists: [],
    items: items.data ?? [],
    tasks: tasks.data ?? [],
    comments: [],
    reminders: reminders.data ?? [],
    notes: [],
    entries: [],
    actions: [],
    activity: [],
    notifications: [],
    projects: [],
    info: [],
    maintenance: maintenance.data ?? [],
    maintenanceLog: [],
    files: [],
    briefings: [],
  } as unknown as Snapshot;
  return { household: household.data, prefs: prefs.data, snap };
}
