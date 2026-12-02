import { z } from "zod";
import { createHash } from "node:crypto";
import { QuestSchema, type Quest } from "../quests/types";

/*
  What the model must return: a flat, simple shape (structured outputs guarantee the JSON matches). We then convert
  and re-validate against the app's strict QuestSchema, and run safety rules, before anything reaches a family.
*/

export const LAUNCH_CATEGORIES = ["family-adventure", "kids-mission", "rainy-day", "indoor", "outdoor", "creative", "scavenger-hunt", "educational", "free", "cheap-adventure", "spontaneous-challenge", "couples"] as const;

export const AiQuestSchema = z.object({
  title: z.string(),
  tagline: z.string(),
  category: z.enum(LAUNCH_CATEGORIES),
  tags: z.array(z.string()),
  difficulty: z.enum(["easy", "medium", "hard"]),
  minutes_min: z.number(),
  minutes_max: z.number(),
  cost_min_usd: z.number(),
  cost_max_usd: z.number(),
  setting: z.enum(["indoor", "outdoor", "either"]),
  energy: z.enum(["low", "medium", "high"]),
  age_min: z.number(),
  age_max: z.number(),
  supplies: z.array(z.string()),
  steps: z.array(z.object({ title: z.string(), text: z.string(), tip: z.string() })),
  safety: z.array(z.string()),
  why_it_fits: z.string(),
});
export const AiResponseSchema = z.object({ quests: z.array(AiQuestSchema) });
export type AiQuest = z.infer<typeof AiQuestSchema>;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(n)));
const tag = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "").slice(0, 30);

/** Converts and strictly validates one AI quest. Returns null if it doesn't make the cut. */
export function toQuest(a: AiQuest, template: string): (Quest & { why: string }) | null {
  const minMin = clamp(a.minutes_min, 5, 600);
  const steps = a.steps
    .filter((s) => s.text.trim().length > 2)
    .slice(0, 12)
    .map((s) => ({ title: s.title.trim().slice(0, 80) || undefined, text: s.text.trim().slice(0, 500), tip: s.tip.trim().slice(0, 240) || undefined }));
  const key = `ai:${createHash("sha256").update(`${a.title}|${steps.map((s) => s.text).join("|")}`).digest("hex").slice(0, 16)}`;
  const parsed = QuestSchema.safeParse({
    key,
    source: "ai",
    title: a.title.trim().slice(0, 70),
    tagline: a.tagline.trim().slice(0, 200),
    category: a.category,
    tags: [...new Set(a.tags.map(tag).filter(Boolean))].slice(0, 10),
    difficulty: a.difficulty,
    minutes: { min: minMin, max: clamp(Math.max(a.minutes_max, minMin), minMin, 720) },
    cost: { min: clamp(a.cost_min_usd, 0, 500), max: clamp(Math.max(a.cost_max_usd, a.cost_min_usd), 0, 1000) },
    setting: a.setting,
    energy: a.energy,
    ages: { min: clamp(a.age_min, 2, 99), max: clamp(Math.max(a.age_max, a.age_min), 2, 99) },
    audience: [template === "couples" ? "couples" : "family"],
    // AI never names venues: every AI quest is an "anywhere" quest.
    kind: "anywhere",
    supplies: a.supplies.map((s) => s.trim().slice(0, 120)).filter(Boolean).slice(0, 15),
    steps,
    safety: a.safety.map((s) => s.trim().slice(0, 240)).filter(Boolean).slice(0, 6),
    quality: 0.62,
    weather: ["any"],
  });
  return parsed.success ? { ...parsed.data, why: a.why_it_fits.trim().slice(0, 200) } : null;
}
