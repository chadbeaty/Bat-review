"use client";

import { track } from "./analytics";
import type { Quest } from "./quests/types";
import { logEvent } from "./store/store";
import { ensureUser, supabase } from "./supabase/client";

export type ReportReason = "unsafe" | "wrong-info" | "not-fun" | "inappropriate" | "other";

/** Sends a quest to the admin review queue, and makes sure this family never sees it again. */
export async function reportQuest(q: Quest, reason: ReportReason, note?: string) {
  logEvent(q, "dismissed");
  track("quest_reported", { reason });
  const sb = supabase();
  if (!sb) return;
  const uid = await ensureUser();
  if (!uid) return;
  await sb.from("quest_reports").insert({ user_id: uid, quest_key: q.key, reason, note: note?.slice(0, 500) ?? null });
}
