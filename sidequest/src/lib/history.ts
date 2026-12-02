import { z } from "zod";
import { CATEGORY_IDS } from "./quests/types";

/*
  Quest history: everything a family did with a quest. This is the learning signal. Completed, saved, rated and
  shared quests pull similar quests up; skipped and dismissed ones push them down. Older signals fade (30-day
  half-life) so tastes can change as kids grow.
*/

export const EVENT_TYPES = ["served", "viewed", "started", "completed", "skipped", "dismissed", "saved", "unsaved", "shared"] as const;
export type QuestEventType = (typeof EVENT_TYPES)[number];

export const QuestEventSchema = z.object({
  id: z.string(),
  questKey: z.string().max(120),
  type: z.enum(EVENT_TYPES),
  at: z.string(),
  category: z.enum(CATEGORY_IDS),
  tags: z.array(z.string().max(30)).max(12),
  title: z.string().max(80),
});
export type QuestEvent = z.infer<typeof QuestEventSchema>;

export const RatingSchema = z.object({
  questKey: z.string().max(120),
  fun: z.number().int().min(1).max(5),
  /** 1 = way too easy, 3 = just right, 5 = way too hard. */
  difficulty: z.number().int().min(1).max(5),
  costAccuracy: z.enum(["less", "right", "more"]),
  again: z.boolean(),
  note: z.string().max(500).optional(),
  at: z.string(),
});
export type Rating = z.infer<typeof RatingSchema>;

const HALF_LIFE_DAYS = 30;
const EVENT_WEIGHT: Record<QuestEventType, number> = {
  served: -0.04,
  viewed: 0.05,
  started: 0.3,
  completed: 1.0,
  skipped: -0.25,
  dismissed: -0.7,
  saved: 0.5,
  unsaved: -0.3,
  shared: 0.5,
};

export type Affinity = {
  tags: Map<string, number>;
  categories: Map<string, number>;
  /** For each tag, the best-loved quest that carries it, so reasons can say "more like X". */
  exemplar: Map<string, { title: string; strength: number }>;
};

function decay(at: string, now: Date): number {
  const days = Math.max(0, (now.getTime() - new Date(at).getTime()) / 86_400_000);
  return Math.pow(0.5, days / HALF_LIFE_DAYS);
}

/** Learns which tags and categories this family likes from everything they've done. Values are in (-1, 1). */
export function computeAffinity(events: QuestEvent[], ratings: Rating[], now = new Date()): Affinity {
  const rawTags = new Map<string, number>();
  const rawCats = new Map<string, number>();
  const exemplar = new Map<string, { title: string; strength: number }>();
  const meta = new Map<string, { tags: string[]; category: string; title: string }>();

  const add = (tags: string[], category: string, w: number, title?: string) => {
    const per = w / Math.sqrt(Math.max(1, tags.length));
    for (const t of tags) {
      rawTags.set(t, (rawTags.get(t) ?? 0) + per);
      if (title && w > 0.6) {
        const cur = exemplar.get(t);
        if (!cur || cur.strength < w) exemplar.set(t, { title, strength: w });
      }
    }
    rawCats.set(category, (rawCats.get(category) ?? 0) + w * 0.6);
  };

  for (const e of events) {
    meta.set(e.questKey, { tags: e.tags, category: e.category, title: e.title });
    add(e.tags, e.category, EVENT_WEIGHT[e.type] * decay(e.at, now), e.type === "completed" ? e.title : undefined);
  }
  for (const r of ratings) {
    const m = meta.get(r.questKey);
    if (!m) continue;
    const w = ((r.fun - 3) * 0.5 + (r.again ? 0.6 : -0.6) - Math.abs(r.difficulty - 3) * 0.1) * decay(r.at, now);
    add(m.tags, m.category, w, r.fun >= 4 ? m.title : undefined);
  }

  const squash = (m: Map<string, number>) => new Map([...m].map(([k, v]) => [k, Math.tanh(v / 2)]));
  return { tags: squash(rawTags), categories: squash(rawCats), exemplar };
}

/** A place quest's key is "lib:slug@place-id"; the base key is the quest itself. */
export function baseKey(key: string): string {
  const i = key.indexOf("@");
  return i < 0 ? key : key.slice(0, i);
}

/** The most recent event of each type for each quest (by base key). */
export function lastEventAt(events: QuestEvent[]): Map<string, Partial<Record<QuestEventType, number>>> {
  const out = new Map<string, Partial<Record<QuestEventType, number>>>();
  for (const e of events) {
    const t = new Date(e.at).getTime();
    const k = baseKey(e.questKey);
    const cur = out.get(k) ?? {};
    if (!cur[e.type] || cur[e.type]! < t) cur[e.type] = t;
    out.set(k, cur);
  }
  return out;
}

/** Monday-based week key, e.g. "2026-11-30". */
export function weekKey(d: Date): string {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - day);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

/** Consecutive weeks (ending this week or last week) with at least one completed quest. Weekly, not daily: parents have lives. */
export function weekStreak(events: QuestEvent[], now = new Date()): number {
  const weeks = new Set(events.filter((e) => e.type === "completed").map((e) => weekKey(new Date(e.at))));
  let streak = 0;
  const cursor = new Date(now);
  if (!weeks.has(weekKey(cursor))) cursor.setDate(cursor.getDate() - 7);
  while (weeks.has(weekKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 7);
  }
  return streak;
}
