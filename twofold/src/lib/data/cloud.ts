"use client";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { FILE_BUCKET, LIVE_TABLES, StoreError, type LiveStatus, type Store } from "./store";
import type { ChangeEvent, Snapshot, TableName, Tables } from "./types";

function daysAgo(n: number) {
  return new Date(Date.now() - n * 86_400_000).toISOString();
}

function toStoreError(err: PostgrestError | Error | null | undefined, fallback: string): StoreError {
  const e = err as (PostgrestError & { status?: number }) | undefined;
  const msg = e?.message ?? fallback;
  // No code usually means the request never reached the database (offline, timeout, 5xx).
  const transient = !e?.code || /fetch|network|timeout|load failed|503|502|504/i.test(msg);
  return new StoreError(transient ? "Can't reach TwoFold right now." : friendly(msg), transient);
}

function friendly(msg: string): string {
  if (/row-level security|permission denied|not a member/i.test(msg)) return "You don't have access to that.";
  if (/assignee is not a member/i.test(msg)) return "That person isn't in this household.";
  if (/check constraint|violates/i.test(msg)) return "Something in that change isn't allowed.";
  return msg.length < 120 ? msg : "That change couldn't be saved.";
}

export class CloudStore implements Store {
  mode = "cloud" as const;
  constructor(
    private sb: SupabaseClient,
    public userId: string,
    public householdId: string,
  ) {}

  async putFile(path: string, file: Blob): Promise<void> {
    const { error } = await this.sb.storage.from(FILE_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw toStoreError(error, "That file couldn't be uploaded.");
  }

  async fileUrl(path: string): Promise<string> {
    const { data, error } = await this.sb.storage.from(FILE_BUCKET).createSignedUrl(path, 600);
    if (error || !data) throw toStoreError(error, "That file couldn't be opened.");
    return data.signedUrl;
  }

  async removeFile(path: string): Promise<void> {
    await this.sb.storage.from(FILE_BUCKET).remove([path]);
  }

  async load(): Promise<Snapshot> {
    const h = this.householdId;
    const q = this.sb;
    const [household, members, people, prefs, memberPrefs, lists, items, tasks, reminders, notes, entries, activity, notifications, comments, projects, info, maintenance, maintenanceLog, files, briefings] = await Promise.all([
      q.from("households").select("*").eq("id", h).single(),
      q.from("household_members").select("*").eq("household_id", h).order("joined_at"),
      q.from("household_people").select("*").eq("household_id", h).is("deleted_at", null).order("created_at"),
      q.from("household_preferences").select("*").eq("household_id", h).maybeSingle(),
      q.from("household_member_preferences").select("*").eq("household_id", h).eq("user_id", this.userId).maybeSingle(),
      q.from("shopping_lists").select("*").eq("household_id", h).is("deleted_at", null).order("position"),
      q.from("shopping_items").select("*").eq("household_id", h).is("deleted_at", null).or(`purchased.eq.false,purchased_at.gt.${daysAgo(3)}`).order("created_at"),
      q.from("tasks").select("*").eq("household_id", h).is("deleted_at", null).or(`status.eq.open,completed_at.gt.${daysAgo(14)}`).order("created_at"),
      q.from("reminders").select("*").eq("household_id", h).is("deleted_at", null).or(`done.eq.false,done_at.gt.${daysAgo(7)}`).order("remind_on"),
      q.from("notes").select("*").eq("household_id", h).is("deleted_at", null).order("created_at", { ascending: false }),
      q.from("brain_entries").select("*").eq("household_id", h).is("deleted_at", null).order("created_at", { ascending: false }).limit(40),
      q.from("activity_log").select("*").eq("household_id", h).order("created_at", { ascending: false }).limit(80),
      q.from("notifications").select("*").eq("user_id", this.userId).order("created_at", { ascending: false }).limit(30),
      q.from("task_comments").select("*").eq("household_id", h).is("deleted_at", null).order("created_at", { ascending: false }).limit(300),
      q.from("projects").select("*").eq("household_id", h).is("deleted_at", null).order("created_at"),
      q.from("info_items").select("*").eq("household_id", h).is("deleted_at", null).order("title"),
      q.from("maintenance").select("*").eq("household_id", h).is("deleted_at", null).order("next_due", { nullsFirst: false }),
      q.from("maintenance_log").select("*").eq("household_id", h).is("deleted_at", null).order("done_on", { ascending: false }).limit(300),
      q.from("files").select("*").eq("household_id", h).is("deleted_at", null).order("created_at"),
      q.from("briefings").select("*").eq("household_id", h).is("deleted_at", null).gte("for_date", daysAgo(8).slice(0, 10)).order("for_date", { ascending: false }),
    ]);
    const failed = [household, members, people, prefs, memberPrefs, lists, items, tasks, reminders, notes, entries, activity, notifications, comments, projects, info, maintenance, maintenanceLog, files, briefings].find((r) => r.error);
    if (failed?.error) throw toStoreError(failed.error, "Couldn't load your household.");
    const entryIds = (entries.data ?? []).map((e) => e.id);
    const actions = entryIds.length ? await q.from("ai_actions").select("*").in("entry_id", entryIds) : { data: [], error: null };
    if (actions.error) throw toStoreError(actions.error, "Couldn't load your household.");
    return {
      household: household.data,
      members: members.data ?? [],
      people: people.data ?? [],
      prefs: prefs.data ?? { household_id: h, auto_organize_low_risk: false, ai_uses_household_context: true, briefing: "daily", updated_at: new Date().toISOString() },
      memberPrefs: memberPrefs.data,
      lists: lists.data ?? [],
      items: items.data ?? [],
      tasks: tasks.data ?? [],
      comments: (comments.data ?? []).reverse(),
      reminders: reminders.data ?? [],
      notes: notes.data ?? [],
      entries: entries.data ?? [],
      actions: actions.data ?? [],
      activity: activity.data ?? [],
      notifications: notifications.data ?? [],
      projects: projects.data ?? [],
      info: info.data ?? [],
      maintenance: maintenance.data ?? [],
      maintenanceLog: maintenanceLog.data ?? [],
      files: files.data ?? [],
      briefings: briefings.data ?? [],
    };
  }

  async insert<T extends TableName>(table: T, row: Tables[T]): Promise<void> {
    let error: PostgrestError | null = null;
    try {
      ({ error } = await this.sb.from(table).insert(row as never));
    } catch (e) {
      throw toStoreError(e as Error, "Can't reach TwoFold right now.");
    }
    if (error && error.code !== "23505") throw toStoreError(error, "That couldn't be saved.");
  }

  async update<T extends TableName>(table: T, match: Record<string, string>, patch: Partial<Tables[T]>): Promise<void> {
    let error: PostgrestError | null = null;
    try {
      ({ error } = await this.sb.from(table).update(patch as never).match(match));
    } catch (e) {
      throw toStoreError(e as Error, "Can't reach TwoFold right now.");
    }
    if (error) throw toStoreError(error, "That change couldn't be saved.");
  }

  async rpc<R = unknown>(fn: string, args: Record<string, unknown>): Promise<R> {
    const { data, error } = await this.sb.rpc(fn, args);
    if (error) throw toStoreError(error, "That didn't work.");
    return data as R;
  }

  subscribe(onChange: (e: ChangeEvent) => void, onStatus: (s: LiveStatus) => void): () => void {
    onStatus("connecting");
    let channel = this.sb.channel(`household:${this.householdId}:${Math.random().toString(36).slice(2, 8)}`);
    for (const table of LIVE_TABLES) {
      const filter = table === "households" ? `id=eq.${this.householdId}` : table === "notifications" ? `user_id=eq.${this.userId}` : `household_id=eq.${this.householdId}`;
      channel = channel.on("postgres_changes" as never, { event: "*", schema: "public", table, filter } as never, (payload: { eventType: ChangeEvent["type"]; new: Record<string, unknown>; old: Record<string, unknown> }) => {
        onChange({ table, type: payload.eventType, row: payload.eventType === "DELETE" ? payload.old : payload.new });
      });
    }
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") onStatus("live");
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") onStatus("offline");
    });
    return () => {
      void this.sb.removeChannel(channel);
    };
  }
}
