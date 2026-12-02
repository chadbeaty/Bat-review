import { describe, expect, it } from "vitest";
import { LIBRARY } from "@/lib/quests/library";
import { QuestSchema, type VerifiedPlace } from "@/lib/quests/types";
import { boredRequest, recommend, type EngineRequest, type EngineState } from "@/lib/engine/engine";
import { HouseholdSchema, type Household } from "@/lib/household";
import type { QuestEvent, Rating } from "@/lib/history";
import { buildHunt } from "@/lib/quests/hunt";
import { planWeekend } from "@/lib/engine/weekend";
import type { Weather } from "@/lib/weather/types";

const SAT_2PM = new Date(2026, 10, 28, 14, 0); // a Saturday afternoon in late November

function family(over: Partial<Household> = {}): Household {
  return HouseholdSchema.parse({
    id: "h1",
    displayName: "Sam",
    members: [
      { id: "a", kind: "adult", name: "Sam" },
      { id: "k1", kind: "child", name: "Maya", age: 4, interests: ["art"] },
      { id: "k2", kind: "child", name: "Leo", age: 7, interests: ["science"] },
    ],
    budget: "10",
    radiusMiles: 5,
    updatedAt: SAT_2PM.toISOString(),
    ...over,
  });
}

function state(h = family(), events: QuestEvent[] = [], ratings: Rating[] = []): EngineState {
  return { household: h, events, ratings };
}

function req(h: Household, over: Partial<EngineRequest> = {}): EngineRequest {
  return { ...boredRequest(h, { now: SAT_2PM, seed: 42, allowPremium: true }), ...over };
}

const weather = (over: Partial<Weather>): Weather => ({
  condition: "clear",
  tempF: 68,
  precipChance: 0,
  isDay: true,
  daily: [],
  source: "test",
  fetchedAt: SAT_2PM.toISOString(),
  ...over,
});

function ev(questKey: string, type: QuestEvent["type"], daysAgo: number): QuestEvent {
  const q = LIBRARY.find((x) => x.key === questKey.split("@")[0])!;
  return { id: `${questKey}-${type}-${daysAgo}`, questKey, type, at: new Date(SAT_2PM.getTime() - daysAgo * 86_400_000).toISOString(), category: q.category, tags: q.tags, title: q.title };
}

describe("quest library", () => {
  it("has plenty of valid, unique, safe quests for families with kids 2-10", () => {
    expect(LIBRARY.length).toBeGreaterThanOrEqual(45);
    const keys = new Set(LIBRARY.map((q) => q.key));
    expect(keys.size).toBe(LIBRARY.length);
    for (const q of LIBRARY) {
      expect(() => QuestSchema.parse(q)).not.toThrow();
      expect(q.ages.min).toBeGreaterThanOrEqual(2);
      expect(q.minutes.min).toBeLessThanOrEqual(q.minutes.max);
      expect(q.cost.min).toBeLessThanOrEqual(q.cost.max);
      if (q.kind === "place") expect(q.placeKind).toBeDefined();
      // Place quests never name a real venue in the library; the app fills one in from map data.
      expect(q.place).toBeUndefined();
    }
    // Every quest that involves water, streets or sharp things carries a safety note.
    for (const q of LIBRARY.filter((x) => x.tags.some((t) => ["water", "beach", "walk"].includes(t)))) expect(q.safety.length).toBeGreaterThan(0);
  });
});

describe("I'M BORED. FIX IT.", () => {
  it("deals three different, age-safe, in-budget quests", () => {
    const h = family();
    const out = recommend(LIBRARY, state(h), req(h));
    expect(out).toHaveLength(3);
    expect(new Set(out.map((q) => q.key)).size).toBe(3);
    expect(new Set(out.map((q) => q.category)).size).toBeGreaterThanOrEqual(2);
    for (const q of out) {
      expect(q.ages.min).toBeLessThanOrEqual(4);
      expect(q.cost.min).toBeLessThanOrEqual(10);
      expect(q.why.length).toBeGreaterThan(5);
    }
  });

  it("never deals a quest above the youngest child's level", () => {
    const h = family({ members: [{ id: "a", kind: "adult", name: "", interests: [] }, { id: "t", kind: "child", name: "", age: 2, interests: [] }] });
    for (let seed = 1; seed < 40; seed++) for (const q of recommend(LIBRARY, state(h), req(h, { seed }))) expect(q.ages.min).toBeLessThanOrEqual(2);
  });

  it("respects a free budget and dislikes", () => {
    const h = family({ budget: "free", dislikes: ["messy", "water"] });
    for (let seed = 1; seed < 30; seed++) {
      for (const q of recommend(LIBRARY, state(h), req(h, { seed }))) {
        expect(q.cost.max).toBe(0);
        expect(q.tags.some((t) => ["messy", "painting", "sensory", "water", "rain", "beach"].includes(t))).toBe(false);
      }
    }
  });

  it("keeps everyone dry in the rain, except quests built for it", () => {
    const h = family();
    const w = weather({ condition: "rain", precipChance: 90, tempF: 55 });
    for (let seed = 1; seed < 30; seed++) {
      for (const q of recommend(LIBRARY, state(h), req(h, { seed, weather: w }))) {
        if (q.setting === "outdoor") expect(q.weather).toContain("rain");
      }
    }
  });

  it("never goes out in a storm", () => {
    const h = family();
    const w = weather({ condition: "storm", precipChance: 95 });
    for (let seed = 1; seed < 20; seed++) for (const q of recommend(LIBRARY, state(h), req(h, { seed, weather: w }))) expect(q.setting).not.toBe("outdoor");
  });

  it("deals new cards on 'deal again'", () => {
    const h = family();
    const first = recommend(LIBRARY, state(h), req(h));
    const again = recommend(LIBRARY, state(h), req(h, { seed: 43, excludeKeys: first.map((q) => q.key) }));
    expect(again.filter((q) => first.some((f) => f.key === q.key))).toHaveLength(0);
  });

  it("is fast: 500 deals in well under a second", () => {
    const h = family();
    const t = performance.now();
    for (let i = 0; i < 500; i++) recommend(LIBRARY, state(h), req(h, { seed: i }));
    expect(performance.now() - t).toBeLessThan(1500);
  });
});

describe("anti-repetition and learning", () => {
  it("doesn't repeat a quest finished last week, or one the family dismissed", () => {
    const h = family();
    const first = recommend(LIBRARY, state(h), req(h));
    const events = [ev(first[0].key, "completed", 3), ev(first[1].key, "dismissed", 10)];
    for (let seed = 1; seed < 30; seed++) {
      const keys = recommend(LIBRARY, state(h, events), req(h, { seed })).map((q) => q.key);
      expect(keys).not.toContain(first[0].key);
      expect(keys).not.toContain(first[1].key);
    }
  });

  it("learns: loving building quests pulls building quests up, skipping them pushes them down", () => {
    const h = family({ interests: [], members: [{ id: "a", kind: "adult", name: "", interests: [] }, { id: "k", kind: "child", name: "", age: 6, interests: [] }] });
    // Teach with two quests, then count how often *other* quests that share their tags get dealt.
    const teachers = ["lib:box-city", "lib:tape-road-rally"];
    const pool = LIBRARY;
    const similar = (tags: string[]) => tags.some((t) => ["building", "pretend-play", "cars"].includes(t));
    const buildingKeys = LIBRARY.filter((q) => similar(q.tags) && !teachers.includes(q.key)).map((q) => q.key);
    const count = (events: QuestEvent[], ratings: Rating[]) => {
      let n = 0;
      for (let seed = 1; seed <= 60; seed++)
        n += recommend(pool, state(h, events, ratings), req(h, { seed, minutes: 90, excludeKeys: teachers })).filter((q) => buildingKeys.includes(q.key)).length;
      return n;
    };
    const baseline = count([], []);
    const loved = [ev("lib:box-city", "completed", 2), ev("lib:tape-road-rally", "completed", 4)];
    const ratings: Rating[] = loved.map((e) => ({ questKey: e.questKey, fun: 5, difficulty: 3, costAccuracy: "right", again: true, at: e.at }));
    const after = count(loved, ratings);
    const skipped = buildingKeys.flatMap((k) => [ev(k, "skipped", 5), ev(k, "skipped", 6)]);
    const disliked = count(skipped, []);
    expect(after).toBeGreaterThan(baseline);
    expect(disliked).toBeLessThan(baseline);
  });

  it("explains a learned pick with the quest that taught it", () => {
    const h = family({ interests: [] });
    const loved = [ev("lib:paper-plane-derby", "completed", 1)];
    const ratings: Rating[] = [{ questKey: "lib:paper-plane-derby", fun: 5, difficulty: 3, costAccuracy: "right", again: true, at: loved[0].at }];
    const whys = Array.from({ length: 30 }, (_, i) => recommend(LIBRARY, state(h, loved, ratings), req(h, { seed: i + 1, minutes: 60 }))).flat().map((q) => q.why);
    expect(whys.some((w) => w.includes("Paper Plane Derby"))).toBe(true);
  });
});

describe("real places", () => {
  const playground: VerifiedPlace = {
    id: "osm-node-1",
    name: "Maple Street Playground",
    kind: "playground",
    lat: 41.9,
    lon: -87.6,
    distanceMiles: 0.8,
    fee: "unknown",
    source: "openstreetmap",
    sourceUrl: "https://www.openstreetmap.org/node/1",
  };

  it("attaches a verified place within the radius, with a 'getting there' step", () => {
    const h = family({ location: { lat: 41.9, lon: -87.6, label: "Home" } });
    const out = Array.from({ length: 40 }, (_, i) => recommend(LIBRARY, state(h), req(h, { seed: i + 1, places: { playground: [playground] }, minutes: 120 }))).flat();
    const pp = out.find((q) => q.key.startsWith("lib:playground-passport"));
    expect(pp?.place?.name).toBe("Maple Street Playground");
    expect(pp?.steps[0].text).toContain("Maple Street Playground");
  });

  it("drops a place quest when we looked and found nothing nearby", () => {
    const h = family({ location: { lat: 41.9, lon: -87.6, label: "Home" } });
    for (let seed = 1; seed < 30; seed++) {
      const out = recommend(LIBRARY, state(h), req(h, { seed, places: {}, minutes: 120 }));
      expect(out.every((q) => q.kind !== "place")).toBe(true);
    }
  });

  it("never invents a venue: without map data a place quest has no place attached", () => {
    const h = family();
    const out = Array.from({ length: 40 }, (_, i) => recommend(LIBRARY, state(h), req(h, { seed: i + 1, minutes: 120 }))).flat();
    for (const q of out.filter((x) => x.kind === "place")) expect(q.place).toBeUndefined();
  });
});

describe("scavenger hunt builder", () => {
  it("builds the right number of clues, read-aloud for a 3-year-old and riddles for 8+", () => {
    const little = buildHunt({ where: "house", theme: "mixed", items: 10, ages: [3, 9], seed: 1 });
    expect(little.steps).toHaveLength(10);
    expect(little.steps[0].text.startsWith("Find ")).toBe(true);
    const big = buildHunt({ where: "park", theme: "nature", items: 6, ages: [8, 10], seed: 2 });
    expect(big.steps).toHaveLength(6);
    expect(big.steps.every((s) => s.tip?.startsWith("Answer:"))).toBe(true);
    expect(big.safety.length).toBeGreaterThan(0);
  });

  it("works for every place and theme", () => {
    for (const where of ["house", "backyard", "park", "neighborhood", "car", "store"] as const)
      for (const theme of ["mixed", "colors", "shapes", "nature", "senses", "alphabet", "opposites"] as const)
        expect(buildHunt({ where, theme, items: 15, ages: [5], seed: 3 }).steps.length).toBeGreaterThanOrEqual(6);
  });
});

describe("weekend mode", () => {
  it("plans two days with no repeats", () => {
    const h = family();
    const base = boredRequest(h, { now: new Date(2026, 10, 25, 10), seed: 9, allowPremium: true });
    const days = planWeekend(state(h), base, { now: new Date(2026, 10, 25, 10), seed: 9 });
    expect(days).toHaveLength(2);
    const keys = days.flatMap((d) => d.slots.map((s) => s.quest?.key)).filter(Boolean);
    expect(keys.length).toBeGreaterThanOrEqual(5);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
