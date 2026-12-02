"use client";

import type { Household } from "./household";
import { HouseholdSchema } from "./household";
import type { QuestEvent, Rating } from "./history";
import { QuestSchema, type Quest } from "./quests/types";
import { ensureUser, supabase } from "./supabase/client";

/*
  Cloud mirror. Every change on the device is queued here and written to the family's private rows when Supabase is
  configured. The queue survives reloads and offline stretches; writes are idempotent (upserts keyed by ids made on
  the device) so a retry never duplicates anything. Without Supabase this is a no-op and the app stays device-only.
*/

export type SyncOp =
  | { kind: "household"; household: Household }
  | { kind: "event"; event: QuestEvent; source: Quest["source"] }
  | { kind: "saved"; questKey: string; quest: Quest; on: boolean }
  | { kind: "completed"; questKey: string; quest: Quest; minutes?: number }
  | { kind: "rating"; rating: Rating };

const KEY = "sidequest:sync";
let flushing = false;
let timer: ReturnType<typeof setTimeout> | null = null;

function read(): SyncOp[] {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}
function write(ops: SyncOp[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(ops.slice(-2000)));
  } catch {}
}

export function enqueueSync(op: SyncOp) {
  if (typeof window === "undefined" || !supabase()) return;
  const ops = read();
  // Only the latest household snapshot matters.
  write(op.kind === "household" ? [...ops.filter((o) => o.kind !== "household"), op] : [...ops, op]);
  if (!timer) timer = setTimeout(() => void flushSync(), 2500);
}

function snapshot(q: Quest) {
  // Store what's needed to show the quest again; drop the computed "why" and score.
  const { ...rest } = q as Quest & { why?: string; score?: number };
  delete (rest as { why?: string }).why;
  delete (rest as { score?: number }).score;
  return rest;
}

async function apply(op: SyncOp, uid: string): Promise<boolean> {
  const sb = supabase()!;
  switch (op.kind) {
    case "household": {
      const h = op.household;
      const { data: row, error } = await sb
        .from("households")
        .upsert({ owner_id: uid, client_id: h.id, name: h.displayName || null }, { onConflict: "owner_id,client_id" })
        .select("id")
        .single();
      if (error || !row) return false;
      const members = h.members.map((m, i) => ({
        household_id: row.id,
        owner_id: uid,
        client_id: m.id,
        kind: m.kind,
        display_name: m.name,
        age: m.kind === "child" ? (m.age ?? null) : null,
        interests: m.interests,
        position: i,
      }));
      const r1 = await sb.from("household_members").upsert(members, { onConflict: "household_id,client_id" });
      if (r1.error) return false;
      const keep = h.members.map((m) => `"${m.id.replace(/"/g, "")}"`).join(",");
      await sb.from("household_members").delete().eq("household_id", row.id).not("client_id", "in", `(${keep})`);
      const r2 = await sb.from("preferences").upsert({
        household_id: row.id,
        owner_id: uid,
        budget: h.budget,
        radius_miles: h.radiusMiles,
        transport: h.transport,
        setting: h.setting,
        interests: h.interests,
        dislikes: h.dislikes,
        location_lat: h.location?.lat ?? null,
        location_lon: h.location?.lon ?? null,
        location_label: h.location?.label ?? null,
        onboarded_at: h.onboardedAt ?? null,
      });
      return !r2.error;
    }
    case "event": {
      const e = op.event;
      const { error } = await sb.from("quest_events").upsert(
        { id: e.id, user_id: uid, quest_key: e.questKey, type: e.type, category: e.category, tags: e.tags, title: e.title, source: op.source, occurred_at: e.at },
        { onConflict: "id", ignoreDuplicates: true },
      );
      return !error;
    }
    case "saved": {
      const { error } = op.on
        ? await sb.from("saved_quests").upsert({ user_id: uid, quest_key: op.questKey, snapshot: snapshot(op.quest) })
        : await sb.from("saved_quests").delete().eq("user_id", uid).eq("quest_key", op.questKey);
      return !error;
    }
    case "completed": {
      const { error } = await sb.from("completed_quests").insert({ user_id: uid, quest_key: op.questKey, snapshot: snapshot(op.quest), minutes: op.minutes ?? null });
      return !error;
    }
    case "rating": {
      const r = op.rating;
      const { error } = await sb.from("quest_ratings").upsert({
        user_id: uid,
        quest_key: r.questKey,
        fun: r.fun,
        difficulty: r.difficulty,
        cost_accuracy: r.costAccuracy,
        again: r.again,
        note: r.note ?? null,
        rated_at: r.at,
      });
      return !error;
    }
  }
}

export async function flushSync() {
  timer = null;
  if (flushing || typeof window === "undefined" || !supabase()) return;
  flushing = true;
  try {
    const uid = await ensureUser();
    if (!uid) return;
    let ops = read();
    while (ops.length) {
      const ok = await apply(ops[0], uid).catch(() => false);
      if (!ok) break; // offline or a transient error: try again later
      ops = ops.slice(1);
      write(ops);
    }
  } finally {
    flushing = false;
  }
}

export type CloudSnapshot = {
  household?: Household;
  events: QuestEvent[];
  ratings: Rating[];
  saved: Record<string, { at: string }>;
  quests: Record<string, Quest>;
};

/** Reads everything this account has in the cloud (used after signing in on a new phone). */
export async function pullFromCloud(): Promise<CloudSnapshot | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return null;
  const { data: hh } = await sb.from("households").select("id, client_id, name, updated_at").order("updated_at", { ascending: false }).limit(1);
  let household: Household | undefined;
  if (hh?.[0]) {
    const [{ data: members }, { data: prefs }] = await Promise.all([
      sb.from("household_members").select("*").eq("household_id", hh[0].id).order("position"),
      sb.from("preferences").select("*").eq("household_id", hh[0].id).maybeSingle(),
    ]);
    const parsed = HouseholdSchema.safeParse({
      id: hh[0].client_id,
      displayName: hh[0].name ?? "",
      members: (members ?? []).map((m) => ({ id: m.client_id, kind: m.kind, name: m.display_name, age: m.age ?? undefined, interests: m.interests })),
      interests: prefs?.interests ?? [],
      dislikes: prefs?.dislikes ?? [],
      budget: prefs?.budget,
      radiusMiles: prefs?.radius_miles,
      transport: prefs?.transport,
      setting: prefs?.setting,
      location: prefs?.location_lat != null ? { lat: Number(prefs.location_lat), lon: Number(prefs.location_lon), label: prefs.location_label ?? "Near you" } : undefined,
      onboardedAt: prefs?.onboarded_at ?? undefined,
      updatedAt: hh[0].updated_at,
    });
    if (parsed.success) household = parsed.data;
  }
  const [{ data: evs }, { data: rts }, { data: sv }] = await Promise.all([
    sb.from("quest_events").select("*").order("occurred_at", { ascending: false }).limit(1500),
    sb.from("quest_ratings").select("*"),
    sb.from("saved_quests").select("*"),
  ]);
  const events: QuestEvent[] = (evs ?? [])
    .reverse()
    .map((e) => ({ id: e.id, questKey: e.quest_key, type: e.type, at: e.occurred_at, category: e.category, tags: e.tags, title: e.title }));
  const ratings: Rating[] = (rts ?? []).map((r) => ({
    questKey: r.quest_key,
    fun: r.fun,
    difficulty: r.difficulty,
    costAccuracy: r.cost_accuracy,
    again: r.again,
    note: r.note ?? undefined,
    at: r.rated_at,
  }));
  const saved: CloudSnapshot["saved"] = {};
  const quests: CloudSnapshot["quests"] = {};
  for (const s of sv ?? []) {
    const q = QuestSchema.safeParse(s.snapshot);
    if (q.success) {
      saved[s.quest_key] = { at: s.created_at };
      quests[s.quest_key] = q.data;
    }
  }
  return { household, events, ratings, saved, quests };
}
