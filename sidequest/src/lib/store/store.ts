"use client";

import { useSyncExternalStore } from "react";
import { z } from "zod";
import { HouseholdSchema, newId, type Household } from "../household";
import { QuestEventSchema, RatingSchema, baseKey, type QuestEvent, type QuestEventType, type Rating } from "../history";
import { QuestSchema, type Quest } from "../quests/types";
import { WeatherSchema, type Weather } from "../weather/types";
import { VerifiedPlaceSchema } from "../quests/types";
import { track } from "../analytics";
import { enqueueSync } from "../sync";

/*
  The device store. Sidequest works fully with no account: the family, their history and their saved quests live
  here (localStorage), and are mirrored to the database when cloud sync is on (src/lib/sync.ts).
  Small, dependency-free: one object, a subscribe list, and useSyncExternalStore.
*/

const KEY = "sidequest:v1";
const MAX_EVENTS = 1500;
const MAX_QUESTS = 250;

const MissionSchema = z.object({ done: z.array(z.number()), startedAt: z.string(), supplies: z.array(z.number()).default([]) });

const PlacesCacheSchema = z.object({
  at: z.string(),
  lat: z.number(),
  lon: z.number(),
  radius: z.number(),
  byKind: z.record(z.string(), z.array(VerifiedPlaceSchema)),
});

const StateSchema = z.object({
  household: HouseholdSchema.optional(),
  events: z.array(QuestEventSchema).default([]),
  ratings: z.array(RatingSchema).default([]),
  saved: z.record(z.string(), z.object({ at: z.string() })).default({}),
  quests: z.record(z.string(), QuestSchema).default({}),
  missions: z.record(z.string(), MissionSchema).default({}),
  lastDeal: z.object({ keys: z.array(z.string()), at: z.string(), seed: z.number() }).optional(),
  weather: WeatherSchema.optional(),
  places: PlacesCacheSchema.optional(),
  plan: z.enum(["free", "premium"]).default("free"),
  deviceId: z.string().default(""),
  hiddenKeys: z.array(z.string()).default([]),
  aiUsage: z.object({ month: z.string(), count: z.number() }).optional(),
});
export type AppState = z.infer<typeof StateSchema>;
export type PlacesCache = z.infer<typeof PlacesCacheSchema>;

const EMPTY: AppState = StateSchema.parse({});
let state: AppState = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function load(): AppState {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? StateSchema.safeParse(JSON.parse(raw)) : null;
    const s = parsed?.success ? parsed.data : StateSchema.parse({});
    if (!s.deviceId) s.deviceId = newId();
    return s;
  } catch {
    return { ...EMPTY, deviceId: newId() };
  }
}

function ensure() {
  if (!loaded && typeof window !== "undefined") {
    state = load();
    loaded = true;
  }
}

function persist() {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked (private mode): the app keeps working for this visit.
  }
}

export function getState(): AppState {
  ensure();
  return state;
}

export function setState(update: (s: AppState) => AppState) {
  ensure();
  state = update(state);
  persist();
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      state = load();
      listeners.forEach((x) => x());
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

/** Subscribes a component to the store. Returns undefined during server render and the first client render. */
export function useStore<T>(select: (s: AppState) => T): T | undefined {
  return useSyncExternalStore(
    subscribe,
    () => select(getState()),
    () => undefined,
  );
}

/** True once the store has loaded on the client. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

// ── Actions ──────────────────────────────────────────────────────────────────────────────────────

export function saveHousehold(h: Household) {
  const next = HouseholdSchema.parse({ ...h, updatedAt: new Date().toISOString() });
  setState((s) => ({ ...s, household: next }));
  enqueueSync({ kind: "household", household: next });
}

export function cacheQuests(qs: Quest[]) {
  setState((s) => {
    const quests = { ...s.quests };
    for (const q of qs) quests[q.key] = QuestSchema.parse(q);
    const keys = Object.keys(quests);
    if (keys.length > MAX_QUESTS) {
      const keep = new Set([...Object.keys(s.saved), ...Object.keys(s.missions), ...keys.slice(-MAX_QUESTS)]);
      for (const k of keys) if (!keep.has(k)) delete quests[k];
    }
    return { ...s, quests };
  });
}

export function logEvent(q: Quest, type: QuestEventType, extra: Record<string, unknown> = {}) {
  const e: QuestEvent = { id: newId(), questKey: q.key, type, at: new Date().toISOString(), category: q.category, tags: q.tags, title: q.title };
  setState((s) => ({ ...s, events: [...s.events, e].slice(-MAX_EVENTS) }));
  enqueueSync({ kind: "event", event: e, source: q.source });
  if (type !== "served") track(`quest_${type}`, { quest: baseKey(q.key), category: q.category, source: q.source, ...extra });
}

export function logServed(qs: Quest[], seed: number, mode: string) {
  const at = new Date().toISOString();
  const evs: QuestEvent[] = qs.map((q) => ({ id: newId(), questKey: q.key, type: "served", at, category: q.category, tags: q.tags, title: q.title }));
  setState((s) => ({ ...s, events: [...s.events, ...evs].slice(-MAX_EVENTS), lastDeal: { keys: qs.map((q) => q.key), at, seed } }));
  for (const e of evs) enqueueSync({ kind: "event", event: e, source: qs.find((q) => q.key === e.questKey)?.source ?? "library" });
  track("quests_generated", { mode, count: qs.length, sources: [...new Set(qs.map((q) => q.source))].join(",") });
}

export function toggleSave(q: Quest): boolean {
  const on = !getState().saved[q.key];
  cacheQuests([q]);
  setState((s) => {
    const saved = { ...s.saved };
    if (on) saved[q.key] = { at: new Date().toISOString() };
    else delete saved[q.key];
    return { ...s, saved };
  });
  logEvent(q, on ? "saved" : "unsaved");
  enqueueSync({ kind: "saved", questKey: q.key, quest: q, on });
  return on;
}

export function startMission(q: Quest) {
  cacheQuests([q]);
  const existing = getState().missions[q.key];
  if (!existing) {
    setState((s) => ({ ...s, missions: { ...s.missions, [q.key]: { done: [], supplies: [], startedAt: new Date().toISOString() } } }));
    logEvent(q, "started");
  }
}

export function updateMission(key: string, patch: Partial<z.infer<typeof MissionSchema>>) {
  setState((s) => {
    const m = s.missions[key];
    if (!m) return s;
    return { ...s, missions: { ...s.missions, [key]: { ...m, ...patch } } };
  });
}

export function completeMission(q: Quest, minutesTaken?: number) {
  setState((s) => {
    const missions = { ...s.missions };
    delete missions[q.key];
    return { ...s, missions };
  });
  logEvent(q, "completed", { minutes: minutesTaken });
  enqueueSync({ kind: "completed", questKey: q.key, quest: q, minutes: minutesTaken });
}

export function abandonMission(key: string) {
  setState((s) => {
    const missions = { ...s.missions };
    delete missions[key];
    return { ...s, missions };
  });
}

export function rateQuest(r: Omit<Rating, "at">) {
  const rating = RatingSchema.parse({ ...r, at: new Date().toISOString() });
  setState((s) => ({ ...s, ratings: [...s.ratings.filter((x) => x.questKey !== r.questKey), rating] }));
  track("quest_rated", { quest: baseKey(r.questKey), fun: r.fun, again: r.again });
  enqueueSync({ kind: "rating", rating });
}

export function setWeather(w: Weather) {
  setState((s) => ({ ...s, weather: w }));
}

export function setPlaces(p: PlacesCache) {
  setState((s) => ({ ...s, places: p }));
}

export function setPlan(plan: AppState["plan"]) {
  setState((s) => ({ ...s, plan }));
}

export function setHiddenKeys(keys: string[]) {
  setState((s) => ({ ...s, hiddenKeys: keys }));
}

export function bumpAiUsage(n: number) {
  const month = new Date().toISOString().slice(0, 7);
  setState((s) => ({ ...s, aiUsage: { month, count: (s.aiUsage?.month === month ? s.aiUsage.count : 0) + n } }));
}

/** Replaces local data with what the cloud has (used when signing in on a new device). */
export function replaceFromCloud(patch: Partial<AppState>) {
  setState((s) => ({ ...s, ...patch }));
}

export function resetAll() {
  const deviceId = getState().deviceId;
  setState(() => ({ ...StateSchema.parse({}), deviceId }));
}

export function findQuest(key: string): Quest | undefined {
  return getState().quests[key];
}
