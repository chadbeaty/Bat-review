import { z } from "zod";
import { BUDGETS, SETTINGS } from "./quests/types";

/*
  What Sidequest remembers about a family. Lives on the device first (works with no account), mirrored to the
  database when the family is signed in. Names stay on the device and in the family's own private rows; they are
  never sent to the AI provider (only ages are).
*/

export const INTERESTS = [
  { id: "art", label: "Art & drawing", tags: ["art", "drawing", "painting", "crafts"] },
  { id: "building", label: "Building", tags: ["building", "cardboard", "engineering", "fort"] },
  { id: "science", label: "Science", tags: ["science", "experiment", "chemistry"] },
  { id: "nature", label: "Nature & bugs", tags: ["nature", "bugs", "plants", "birds", "hiking"] },
  { id: "active", label: "Running around", tags: ["active", "gross-motor", "obstacle", "dance"] },
  { id: "pretend", label: "Pretend play", tags: ["pretend-play", "theater", "superheroes", "spy"] },
  { id: "books", label: "Books & stories", tags: ["reading", "books", "storytelling", "library"] },
  { id: "music", label: "Music", tags: ["music", "dance", "performance"] },
  { id: "animals", label: "Animals", tags: ["animals", "zoo", "bugs", "stuffed-animals"] },
  { id: "cooking", label: "Cooking", tags: ["cooking", "food", "treat"] },
  { id: "water", label: "Water play", tags: ["water", "bubbles", "beach", "summer"] },
  { id: "cars", label: "Cars & trucks", tags: ["cars"] },
  { id: "puzzles", label: "Puzzles & mysteries", tags: ["mystery", "detective", "puzzle", "math"] },
  { id: "outings", label: "Going places", tags: ["outing", "exploring", "playground", "museum"] },
] as const;
export type InterestId = (typeof INTERESTS)[number]["id"];
export const INTEREST_IDS = INTERESTS.map((i) => i.id) as [InterestId, ...InterestId[]];

/** Things a family can rule out. Each removes quests carrying any of its tags. */
export const DISLIKES = [
  { id: "messy", label: "Big messes", tags: ["messy", "painting", "sensory"] },
  { id: "screens", label: "Screens", tags: ["movie", "photos"] },
  { id: "loud", label: "Loud stuff", tags: ["loud", "music"] },
  { id: "water", label: "Getting wet", tags: ["water", "rain", "beach"] },
  { id: "competition", label: "Competitions", tags: ["competition"] },
  { id: "bugs", label: "Bugs", tags: ["bugs"] },
  { id: "food", label: "Food activities", tags: ["food", "cooking", "treat"] },
  { id: "dark", label: "The dark", tags: ["evening", "stars"] },
] as const;
export type DislikeId = (typeof DISLIKES)[number]["id"];
export const DISLIKE_IDS = DISLIKES.map((i) => i.id) as [DislikeId, ...DislikeId[]];

export const MemberSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(["adult", "child"]),
  name: z.string().max(40).default(""),
  /** Children only. 0-17. */
  age: z.number().int().min(0).max(17).optional(),
  interests: z.array(z.enum(INTEREST_IDS)).max(INTEREST_IDS.length).default([]),
});
export type Member = z.infer<typeof MemberSchema>;

export const LocationSchema = z.object({
  /** Rounded to 2 decimals (about 1 km) before it is stored or sent anywhere. */
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  label: z.string().max(80).default("Near you"),
});
export type Location = z.infer<typeof LocationSchema>;

export const HouseholdSchema = z.object({
  id: z.string().min(1).max(64),
  displayName: z.string().max(40).default(""),
  members: z.array(MemberSchema).min(1).max(12),
  interests: z.array(z.enum(INTEREST_IDS)).default([]),
  dislikes: z.array(z.enum(DISLIKE_IDS)).default([]),
  budget: z.enum(BUDGETS).default("10"),
  radiusMiles: z.number().int().min(0).max(50).default(5),
  transport: z.enum(["car", "walk", "bike", "transit"]).default("car"),
  setting: z.enum(SETTINGS).default("either"),
  location: LocationSchema.optional(),
  onboardedAt: z.string().optional(),
  updatedAt: z.string(),
});
export type Household = z.infer<typeof HouseholdSchema>;

export function roundCoord(n: number): number {
  return Math.round(n * 100) / 100;
}

export function children(h: Household): Member[] {
  return h.members.filter((m) => m.kind === "child");
}

/** Tags a family has said they love: household interests plus every child's own interests. */
export function interestTags(h: Household, memberIds?: string[]): Set<string> {
  const ids = new Set<string>(h.interests);
  for (const m of h.members) if (!memberIds || memberIds.includes(m.id)) m.interests.forEach((i) => ids.add(i));
  const tags = new Set<string>();
  for (const i of INTERESTS) if (ids.has(i.id)) i.tags.forEach((t) => tags.add(t));
  return tags;
}

export function dislikedTags(h: Household): Set<string> {
  const tags = new Set<string>();
  for (const d of DISLIKES) if (h.dislikes.includes(d.id)) d.tags.forEach((t) => tags.add(t));
  return tags;
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `id-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
}

export function emptyHousehold(): Household {
  return HouseholdSchema.parse({
    id: newId(),
    members: [{ id: newId(), kind: "adult", name: "" }],
    updatedAt: new Date().toISOString(),
  });
}
