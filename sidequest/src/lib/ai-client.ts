"use client";

import { computeAffinity } from "./history";
import { dislikedTags, interestTags } from "./household";
import type { Tune } from "@/components/TuneSheet";
import { QuestSchema, type Quest } from "./quests/types";
import { allowPremium } from "./context";
import { bumpAiUsage, getState } from "./store/store";
import { ensureUser } from "./supabase/client";
import { track } from "./analytics";
import { z } from "zod";

/*
  Asks the server to dream up quests with AI. Only what the AI needs leaves the phone: kids' ages (never names),
  budget, time, indoor/outdoor, energy, tags the family likes and dislikes, and a weather word. No location.
*/

export type AiResult = { kind: "ok"; quests: Quest[]; fallback: boolean } | { kind: "error"; message: string };

export function aiContext(opts: { minutes: number; tune?: Tune; exclude?: string[]; template?: string; theme?: string }) {
  const s = getState();
  const h = s.household!;
  const who = opts.tune?.participants?.length ? h.members.filter((m) => opts.tune!.participants!.includes(m.id)) : h.members;
  const aff = computeAffinity(s.events, s.ratings);
  const learnedLikes = [...aff.tags].filter(([, v]) => v > 0.2).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => k);
  const learnedDislikes = [...aff.tags].filter(([, v]) => v < -0.2).sort((a, b) => a[1] - b[1]).slice(0, 6).map(([k]) => k);
  return {
    template: opts.template ?? "family",
    minutes: opts.minutes,
    budget: opts.tune?.budget ?? h.budget,
    setting: opts.tune?.setting ?? h.setting,
    energy: opts.tune?.energy ?? "any",
    kidAges: who.filter((m) => m.kind === "child" && m.age !== undefined).map((m) => m.age!),
    adults: who.filter((m) => m.kind === "adult").length,
    likes: [...new Set([...interestTags(h), ...learnedLikes])].slice(0, 12),
    dislikes: [...new Set([...dislikedTags(h), ...learnedDislikes])].slice(0, 12),
    weather: s.weather ? { condition: s.weather.condition, tempF: Math.round(s.weather.tempF) } : undefined,
    avoidTitles: [...new Set([...(opts.exclude ?? []), ...s.events.filter((e) => e.type === "completed" || e.type === "dismissed").slice(-25).map((e) => e.title)])].slice(0, 30),
    theme: opts.theme,
    beta: allowPremium(s.plan) && s.plan !== "premium",
  };
}

const ResponseSchema = z.object({ quests: z.array(QuestSchema), fallback: z.boolean().default(false), source: z.string().optional() });

export async function generateWithAI(opts: { minutes: number; tune?: Tune; exclude?: string[]; template?: string; theme?: string }): Promise<AiResult> {
  if (!getState().household) return { kind: "error", message: "Set up your family first." };
  await ensureUser();
  track("ai_requested", { template: opts.template ?? "family" });
  try {
    const res = await fetch("/api/quests/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(aiContext(opts)) });
    if (res.status === 402) return { kind: "error", message: "You've used this month's AI ideas. Library quests are unlimited." };
    if (res.status === 429) return { kind: "error", message: "Easy, tiger. Try again in a minute." };
    if (!res.ok) return { kind: "error", message: "Couldn't reach the idea machine. The library still works." };
    const body = ResponseSchema.safeParse(await res.json());
    if (!body.success || !body.data.quests.length) return { kind: "error", message: "Those ideas didn't pass our checks. Try again." };
    if (!body.data.fallback) bumpAiUsage(1);
    return { kind: "ok", quests: body.data.quests, fallback: body.data.fallback };
  } catch {
    return { kind: "error", message: "You look offline. Library quests still work." };
  }
}
