"use client";

import { boredRequest, recommend, type EngineRequest } from "./engine/engine";
import { LIBRARY } from "./quests/library";
import type { Quest, RankedQuest } from "./quests/types";
import { allowPremium, placesForEngine } from "./context";
import { cacheQuests, getState, logServed } from "./store/store";
import { track } from "./analytics";

/*
  Dealing quests on the phone. The pool is the hand-written library plus any AI quests this family generated before
  (so paid-for ideas keep paying off). The engine does the rest in a few milliseconds.
*/

export type Overrides = Partial<Pick<EngineRequest, "minutes" | "budget" | "participants" | "setting" | "energy" | "radiusMiles" | "categories">>;

function pool(): Quest[] {
  const ai = Object.values(getState().quests).filter((q) => q.source === "ai");
  return [...LIBRARY, ...ai];
}

export function deal(opts: { mode: EngineRequest["mode"]; minutes?: number; overrides?: Overrides; exclude?: string[]; count?: number; seed?: number }): RankedQuest[] {
  const s = getState();
  const h = s.household;
  if (!h) return [];
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  const base = boredRequest(h, {
    now: new Date(),
    seed,
    weather: s.weather,
    places: placesForEngine(),
    minutes: opts.minutes,
    allowPremium: allowPremium(s.plan),
    hiddenKeys: s.hiddenKeys,
    excludeKeys: opts.exclude,
  });
  const req: EngineRequest = { ...base, ...opts.overrides, mode: opts.mode, count: opts.count ?? 3 };
  let out = recommend(pool(), { household: h, events: s.events, ratings: s.ratings }, req);
  // Too picky (tiny time window, strict filters)? Loosen time and setting rather than show nothing.
  if (out.length < (opts.count ?? 3) && opts.mode !== "surprise") {
    const loose = recommend(pool(), { household: h, events: s.events, ratings: s.ratings }, { ...req, minutes: Math.max(req.minutes, 60), setting: "either", excludeKeys: [...(req.excludeKeys ?? []), ...out.map((q) => q.key)], count: (opts.count ?? 3) - out.length });
    out = [...out, ...loose];
    if (loose.length) track("deal_loosened", { mode: opts.mode });
  }
  cacheQuests(out);
  logServed(out, seed, opts.mode);
  return out;
}
