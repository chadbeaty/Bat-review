import { z } from "zod";

/*
  Prompt templates. One shared system prompt (stable, so it caches) plus a short per-template brief. The request
  context is ages, budget, time, energy, likes/dislikes and a weather word. Never names, never location.
*/

export const AiRequestSchema = z.object({
  template: z.enum(["family", "couples", "scavenger", "indoor", "places"]).default("family"),
  minutes: z.number().int().min(10).max(480),
  budget: z.enum(["free", "10", "25", "50", "flex"]),
  setting: z.enum(["indoor", "outdoor", "either"]),
  energy: z.enum(["low", "medium", "high", "any"]),
  kidAges: z.array(z.number().int().min(0).max(17)).max(10),
  adults: z.number().int().min(0).max(10),
  likes: z.array(z.string().max(30)).max(12),
  dislikes: z.array(z.string().max(30)).max(12),
  weather: z.object({ condition: z.enum(["clear", "clouds", "fog", "rain", "storm", "snow"]), tempF: z.number().min(-60).max(140) }).optional(),
  avoidTitles: z.array(z.string().max(80)).max(30).default([]),
  theme: z.string().trim().max(60).optional(),
  /** Verified place names for the "places" template only (public venues from map data). */
  places: z.array(z.object({ name: z.string().max(160), kind: z.string().max(30), distanceMiles: z.number() })).max(5).optional(),
});
export type AiRequest = z.infer<typeof AiRequestSchema>;

export const SYSTEM = `You write quests for Sidequest, an app that turns a family's free time into something memorable.
A quest is a short, concrete, genuinely fun activity a tired parent can start within five minutes.

Voice: warm, playful, specific, a little mischievous. Titles are punchy (2-6 words). Taglines sell the fun in one sentence.
Steps are short imperative sentences a parent can read once. Use tips for the clever extra.

Hard rules:
- Real and doable: household items or cheap supplies. Honest time and cost estimates in US dollars.
- Never name a real business, venue, address, opening hours, admission price, event or availability. If an outing fits, describe the kind of place ("a park with a big hill") only.
- Safe and age-appropriate for every child listed. Never involve open flames, blades, weapons, chemicals, heights, roads, unsupervised water, strangers, or anything an adult wouldn't do with young kids. A grown-up handles anything hot.
- Include a safety line whenever water, heat, cutting, small parts or streets are involved.
- age_min must not be above the youngest child's age. Under-3s need no small parts.
- Make the quests different from each other (category, energy, indoor/outdoor) and different from the titles to avoid.
- why_it_fits: one sentence connecting the quest to this family's situation (ages, time, weather, likes). Don't invent facts about them.`;

const BRIEFS: Record<AiRequest["template"], string> = {
  family: "Write 3 family quests for the whole crew.",
  indoor: "Write 3 indoor quests that work in a normal home, ideal for a rainy or too-hot day.",
  scavenger:
    "Write 1 scavenger hunt quest in category scavenger-hunt. Each step is one clue (8-12 steps). For kids under 6 write read-aloud clues (\"Find something...\"); for 8+ write riddles and put the answer in the tip as 'Answer: ...'. Everything must be findable at home or in a yard.",
  couples: "Write 3 at-home date-night quests for two adults after the kids are asleep (category couples). Keep them warm and fun, never explicit.",
  places:
    "Write 1 quest built around one of the listed real places. Use the place name exactly as given and nothing else about it: no hours, prices, features or claims beyond what a place of that kind normally has.",
};

export function buildUserPrompt(r: AiRequest): string {
  const ctx = {
    time_available_minutes: r.minutes,
    budget: r.budget === "flex" ? "flexible" : r.budget === "free" ? "free only" : `under $${r.budget}`,
    indoor_or_outdoor: r.setting,
    energy: r.energy === "any" ? "whatever fits" : r.energy,
    kids_ages: r.kidAges,
    adults: r.adults,
    they_like: r.likes,
    avoid_these_kinds_of_things: r.dislikes,
    weather_now: r.weather ? `${r.weather.condition}, ${r.weather.tempF}°F` : "unknown",
    titles_to_avoid: r.avoidTitles,
    theme: r.theme,
    places: r.template === "places" ? r.places : undefined,
  };
  return `${BRIEFS[r.template]}\n\nFamily context (JSON):\n${JSON.stringify(ctx)}`;
}
