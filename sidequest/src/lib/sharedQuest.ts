import "server-only";
import { cache } from "react";
import { LIBRARY_BY_KEY } from "./quests/library";
import { QuestSchema, type Quest } from "./quests/types";
import { publicSupabase } from "./supabase/server";

/** Resolves a public share slug: library quests by their slug, AI/hunt quests from the shared_quests table. */
export const getSharedQuest = cache(async (slug: string): Promise<Quest | null> => {
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) return null;
  const lib = LIBRARY_BY_KEY.get(`lib:${slug}`);
  if (lib) return lib;
  const sb = publicSupabase();
  if (!sb) return null;
  const { data } = await sb.from("shared_quests").select("content").eq("slug", slug).maybeSingle();
  const parsed = QuestSchema.safeParse(data?.content);
  return parsed.success ? parsed.data : null;
});
