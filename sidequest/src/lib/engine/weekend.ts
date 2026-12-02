import { LIBRARY } from "../quests/library";
import type { CategoryId, Quest, RankedQuest } from "../quests/types";
import type { Weather } from "../weather/types";
import { recommend, type EngineRequest, type EngineState } from "./engine";

/*
  Weekend Mode: a two-day plan with a morning outing, an afternoon quest and a calm evening, matched to each day's
  forecast. No quest repeats across the weekend, and the two mornings go to different kinds of places.
*/

export type Slot = { id: string; label: string; hour: number; minutes: number; energy: EngineRequest["energy"]; categories?: CategoryId[] };
export type WeekendDay = { date: string; label: string; weather?: Weather; slots: { slot: Slot; quest?: RankedQuest }[] };

export const SLOTS: Slot[] = [
  { id: "morning", label: "Morning adventure", hour: 9.5, minutes: 150, energy: "high", categories: ["family-adventure", "outdoor", "cheap-adventure", "free", "scavenger-hunt"] },
  { id: "afternoon", label: "Afternoon quest", hour: 14, minutes: 90, energy: "medium" },
  { id: "evening", label: "Wind-down", hour: 18.5, minutes: 45, energy: "low" },
];

/** The next Saturday and Sunday (or the rest of this weekend if it's already Saturday or Sunday). */
export function upcomingWeekend(now: Date): Date[] {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = d.getDay();
  if (day === 0) return [d];
  const sat = new Date(d);
  sat.setDate(d.getDate() + ((6 - day + 7) % 7));
  const sun = new Date(sat);
  sun.setDate(sat.getDate() + 1);
  return [sat, sun];
}

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Turns a daily forecast into the shape the engine reads. */
export function dayWeather(w: Weather | undefined, date: Date): Weather | undefined {
  const day = w?.daily.find((x) => x.date === iso(date));
  if (!w || !day) return undefined;
  return { ...w, condition: day.condition, tempF: (day.highF * 2 + day.lowF) / 3, precipChance: day.precipChance, isDay: true, daily: [day] };
}

export function planWeekend(
  state: EngineState,
  base: Omit<EngineRequest, "minutes" | "energy" | "mode" | "now" | "weather" | "seed" | "count" | "categories">,
  opts: { now: Date; seed: number; weather?: Weather; pool?: Quest[] },
): WeekendDay[] {
  const pool = opts.pool ?? LIBRARY;
  const used: string[] = [...(base.excludeKeys ?? [])];
  const days = upcomingWeekend(opts.now);
  return days.map((date, di) => {
    const weather = dayWeather(opts.weather, date);
    const slots = SLOTS.map((slot, si) => {
      const at = new Date(date);
      at.setHours(Math.floor(slot.hour), (slot.hour % 1) * 60);
      const req: EngineRequest = {
        ...base,
        minutes: slot.minutes,
        energy: slot.energy,
        mode: "weekend",
        now: at,
        weather,
        seed: opts.seed + di * 101 + si * 7,
        count: 1,
        categories: slot.categories,
        excludeKeys: used.map((k) => k.split("@")[0]),
      };
      let [quest] = recommend(pool, state, req);
      if (!quest && slot.categories) [quest] = recommend(pool, state, { ...req, categories: undefined });
      if (quest) used.push(quest.key);
      return { slot, quest };
    });
    return { date: iso(date), label: date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }), weather, slots };
  });
}
