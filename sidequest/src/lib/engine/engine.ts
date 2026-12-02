import { BUDGET_MAX, CATEGORIES, PLACE_LABEL, type Budget, type CategoryId, type Energy, type PlaceKind, type Quest, type RankedQuest, type Setting, type VerifiedPlace } from "../quests/types";
import { children, dislikedTags, interestTags, type Household } from "../household";
import { baseKey, computeAffinity, lastEventAt, type QuestEvent, type Rating } from "../history";
import { weatherFlags, type Weather } from "../weather/types";

/*
  The Sidequest recommendation engine. Runs on the phone in a few milliseconds, so "I'M BORED. FIX IT." answers
  instantly and costs nothing. Three stages:
    1. Hard filters: safety (ages), time, budget, indoor/outdoor, weather, opening-time sense, dislikes, real places
       within the travel radius, and anti-repetition rules.
    2. Scoring: editorial quality + what the family said they love + what they've actually loved (learned from
       completed / saved / rated / skipped quests) + fit to the moment (time, energy, weather) + novelty.
    3. Diversified pick: three quests that differ from each other (category, indoor vs. out, home vs. going out).
  Every pick carries a plain-English reason built from the factors that actually drove it.
*/

export type Mode = "bored" | "custom" | "surprise" | "weekend";

export type EngineRequest = {
  minutes: number;
  budget: Budget;
  /** Member ids taking part. Empty = whole household. */
  participants: string[];
  setting: Setting;
  energy: Energy | "any";
  radiusMiles: number;
  mode: Mode;
  seed: number;
  now: Date;
  weather?: Weather;
  /** Verified places by kind, nearest first. Undefined = lookup unavailable (quests are shown as ideas). */
  places?: Partial<Record<PlaceKind, VerifiedPlace[]>>;
  /** Whether we know where the family is at all. */
  hasLocation: boolean;
  count?: number;
  /** Keys to leave out (e.g. the cards on screen when the user taps "deal again"). */
  excludeKeys?: string[];
  categories?: CategoryId[];
  /** Admin-hidden quests. */
  hiddenKeys?: string[];
  allowPremium: boolean;
};

export type EngineState = { household: Household; events: QuestEvent[]; ratings: Rating[] };

const TRAVEL_MPH: Record<Household["transport"], number> = { car: 25, bike: 10, walk: 3, transit: 12 };
const DAY = 86_400_000;

/** Small deterministic PRNG so the same seed deals the same cards (tests, "deal again" changes the seed). */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
}

export function travelMinutes(distanceMiles: number, transport: Household["transport"]): number {
  return Math.max(3, Math.round((distanceMiles / TRAVEL_MPH[transport]) * 60 + (transport === "car" ? 4 : 0)));
}

function season(now: Date): "winter" | "spring" | "summer" | "fall" {
  const m = now.getMonth();
  if (m <= 1 || m === 11) return "winter";
  if (m <= 4) return "spring";
  if (m <= 7) return "summer";
  return "fall";
}

/** Energy the moment calls for when the parent didn't say: calmer in the evening. */
export function inferEnergy(now: Date, youngest?: number): Energy | "any" {
  const h = now.getHours();
  if (h >= 19) return "low";
  if (h >= 17 && youngest !== undefined && youngest < 5) return "low";
  return "any";
}

type Candidate = { quest: Quest; score: number; reasons: { text: string; weight: number }[]; place?: VerifiedPlace; travel?: number };

function participantsOf(h: Household, ids: string[]) {
  return ids.length ? h.members.filter((m) => ids.includes(m.id)) : h.members;
}

function filterAndScore(pool: Quest[], state: EngineState, req: EngineRequest): Candidate[] {
  const { household: h } = state;
  const rand = rng(req.seed);
  const now = req.now;
  const hour = now.getHours() + now.getMinutes() / 60;
  const who = participantsOf(h, req.participants);
  const kids = who.filter((m) => m.kind === "child" && m.age !== undefined);
  const ages = kids.map((k) => k.age!) ;
  const youngest = ages.length ? Math.min(...ages) : undefined;
  const oldest = ages.length ? Math.max(...ages) : undefined;
  const loves = interestTags(h, req.participants.length ? req.participants : undefined);
  const hates = dislikedTags(h);
  const affinity = computeAffinity(state.events, state.ratings, now);
  const last = lastEventAt(state.events);
  const flags = weatherFlags(req.weather);
  const budgetMax = BUDGET_MAX[req.budget];
  const energy = req.energy === "any" ? inferEnergy(now, youngest) : req.energy;
  const exclude = new Set([...(req.excludeKeys ?? []), ...(req.hiddenKeys ?? [])]);
  const seasonNow = season(now);

  // How often each category was dealt recently (for variety).
  const recentServed = state.events.filter((e) => e.type === "served" && now.getTime() - new Date(e.at).getTime() < 7 * DAY);
  const catCount = new Map<string, number>();
  for (const e of recentServed.slice(-30)) catCount.set(e.category, (catCount.get(e.category) ?? 0) + 1);
  const doneCats = new Set(state.events.filter((e) => e.type === "completed").map((e) => e.category));

  const out: Candidate[] = [];
  for (const q of pool) {
    if (exclude.has(q.key)) continue;
    if (!CATEGORIES[q.category].launch && q.audience.every((a) => a !== "family")) continue;
    if (req.categories?.length && !req.categories.includes(q.category)) continue;
    if (q.pack === "premium" && !req.allowPremium) continue;

    // Safety first: never below a quest's minimum age. Older kids can tag along a couple of years past the max.
    if (youngest !== undefined && youngest < q.ages.min) continue;
    if (oldest !== undefined && oldest > q.ages.max + 2) continue;

    if (q.tags.some((t) => hates.has(t))) continue;

    // Indoor / outdoor.
    if (req.setting === "indoor" && q.setting === "outdoor") continue;
    if (req.setting === "outdoor" && q.setting === "indoor") continue;

    // Weather and season sense.
    const needs = q.weather.filter((w) => w !== "any");
    const isAny = q.weather.includes("any");
    if (!isAny && needs.length) {
      const ok = needs.some((w) => (flags ? flags[w] : false));
      if (!ok) continue;
    }
    if (q.tags.includes("snow") && !(flags?.snow)) continue;
    if (q.tags.includes("fall") && seasonNow !== "fall") continue;
    if ((q.tags.includes("summer") || q.tags.includes("hot-weather")) && !(flags?.hot || seasonNow === "summer")) continue;
    if (q.setting === "outdoor" && flags && !flags.outdoorOK && !(q.weather.includes("rain") && flags.rain && !flags.storm) && !(q.weather.includes("snow") && flags.snow)) continue;
    if (q.setting === "outdoor" && flags?.storm) continue;

    // Time of day.
    const evening = q.tags.includes("evening") || q.tags.includes("stars");
    if (q.tags.includes("stars") && hour < 17) continue;
    if (hour >= 20 && q.setting === "outdoor" && !evening) continue;
    if (hour >= 19.5 && q.kind === "place") continue;
    if (hour < 7 && q.kind === "place") continue;

    // Real places: attach a verified one within the radius, or show as an idea when lookup isn't available.
    let place: VerifiedPlace | undefined;
    let travel: number | undefined;
    if (q.kind === "place") {
      if (req.radiusMiles <= 0) continue;
      const kind = q.placeKind!;
      const list = req.places?.[kind];
      if (list) {
        const visited = new Set(
          state.events.filter((e) => e.type === "completed" && now.getTime() - new Date(e.at).getTime() < 30 * DAY).map((e) => e.questKey),
        );
        const near = list.filter((p) => p.distanceMiles <= req.radiusMiles && !visited.has(`${q.key}@${p.id}`)).slice(0, 3);
        if (!near.length) continue;
        place = near[Math.floor(rand() * near.length)];
        travel = travelMinutes(place.distanceMiles, h.transport);
      } else if (req.hasLocation && req.places) {
        continue; // we looked and there's nothing of this kind nearby
      }
    }

    // Time available (travel both ways counts).
    const total = q.minutes.min + (travel ? travel * 2 : 0);
    if (total > req.minutes + 5) continue;
    if (q.minutes.max < req.minutes * 0.3) continue;

    // Budget: honest. A quest that can run over the budget is allowed only if it can also come in under it.
    if (q.cost.min > budgetMax) continue;
    if (req.budget === "free" && q.cost.max > 0) continue;

    // Anti-repetition.
    const seen = last.get(q.key) ?? {};
    const t = now.getTime();
    if (seen.dismissed && t - seen.dismissed < 30 * DAY) continue;
    if (seen.skipped && t - seen.skipped < 2 * DAY) continue;
    const lovedAgain = state.ratings.some((r) => baseKey(r.questKey) === q.key && r.again);
    if (seen.completed && t - seen.completed < (lovedAgain ? 5 : 14) * DAY) continue;

    // ── Score ──
    const reasons: Candidate["reasons"] = [];
    let score = q.quality;

    const matches = q.tags.filter((tg) => loves.has(tg));
    if (matches.length) {
      score += 0.3 + Math.min(0.2, (matches.length - 1) * 0.08);
      const fan = who.find((m) => m.kind === "child" && m.name && m.interests.length && interestTags({ ...h, interests: [], members: [m] }).has(matches[0]));
      reasons.push({ text: fan ? `${fan.name} loves ${humanTag(matches[0])}.` : `You said you love ${humanTag(matches[0])}.`, weight: 0.5 });
    }

    // Learned taste.
    const learned = q.tags.reduce((s, tg) => s + (affinity.tags.get(tg) ?? 0), 0) / Math.sqrt(Math.max(1, q.tags.length));
    const cat = affinity.categories.get(q.category) ?? 0;
    score += learned * 0.6 + cat * 0.25;
    if (learned > 0.15) {
      const ex = q.tags.map((tg) => affinity.exemplar.get(tg)).filter(Boolean).sort((a, b) => b!.strength - a!.strength)[0];
      if (ex && ex.title !== q.title) reasons.push({ text: `More like ${ex.title}, which went great.`, weight: 0.7 + learned });
    }

    // Fit to the moment.
    const mid = (q.minutes.min + q.minutes.max) / 2 + (travel ? travel * 2 : 0);
    const fit = 1 - Math.min(1, Math.abs(mid - req.minutes) / Math.max(30, req.minutes));
    score += fit * 0.25;
    if (fit > 0.6) reasons.push({ text: `Fits your ${formatMinutes(req.minutes)}.`, weight: 0.25 });

    if (energy !== "any") {
      const d = Math.abs(levels(q.energy) - levels(energy));
      score += d === 0 ? 0.2 : d === 1 ? 0 : -0.4;
      if (d === 0 && energy === "low") reasons.push({ text: "Calm enough for this time of day.", weight: 0.3 });
      if (d === 0 && energy === "high") reasons.push({ text: "Burns serious energy.", weight: 0.3 });
    }

    if (flags) {
      if (flags.rain && q.weather.includes("rain")) {
        score += 0.25;
        reasons.push({ text: q.setting === "outdoor" ? "Built for a drizzly day." : "Rain-proof.", weight: 0.45 });
      } else if (flags.hot && q.weather.includes("hot")) {
        score += 0.2;
        reasons.push({ text: `It's ${Math.round(req.weather!.tempF)}° out, so this one keeps you cool.`, weight: 0.4 });
      } else if (flags.snow && q.weather.includes("snow")) {
        score += 0.35;
        reasons.push({ text: "It's snowing. Go.", weight: 0.6 });
      } else if (flags.outdoorOK && q.setting === "outdoor" && !flags.hot && !flags.cold) {
        score += 0.15;
        reasons.push({ text: `${Math.round(req.weather!.tempF)}° and dry: good outside weather.`, weight: 0.35 });
      }
    }

    if (q.cost.max === 0 && req.budget !== "free") {
      score += 0.05;
      reasons.push({ text: "Costs nothing.", weight: 0.15 });
    } else if (req.budget === "free") {
      reasons.push({ text: "Totally free.", weight: 0.2 });
    }

    if (place) {
      score += 0.1 - Math.min(0.2, place.distanceMiles / Math.max(5, req.radiusMiles) / 5);
      reasons.push({ text: `${place.name} is ${place.distanceMiles.toFixed(1)} mi away.`, weight: 0.55 });
    } else if (q.kind === "place") {
      score -= 0.25; // can't point at a real venue right now: still a fine idea, ranked lower
    }

    // Variety.
    score -= Math.min(0.4, (catCount.get(q.category) ?? 0) * 0.08);
    if (seen.served && t - seen.served < DAY && !seen.started && !seen.saved) score -= 0.5;
    if (!doneCats.has(q.category) && state.events.some((e) => e.type === "completed")) {
      score += req.mode === "surprise" ? 0.35 : 0.08;
      if (req.mode === "surprise") reasons.push({ text: `Something new: you haven't done a ${CATEGORIES[q.category].label.toLowerCase()} quest yet.`, weight: 0.5 });
    }

    // A touch of luck (a lot of luck for Surprise Me).
    score += rand() * (req.mode === "surprise" ? 0.8 : 0.18);

    if (ages.length && reasons.length < 2) {
      const unique = [...new Set(ages)].sort((a, b) => a - b);
      reasons.push({ text: `Works for ${unique.length === 1 ? `a ${unique[0]}-year-old` : `ages ${unique.slice(0, -1).join(", ")} and ${unique.at(-1)}`}.`, weight: 0.1 });
    }

    out.push({ quest: q, score, reasons, place, travel });
  }
  return out;
}

function levels(e: Energy): number {
  return e === "low" ? 0 : e === "medium" ? 1 : 2;
}

const TAG_WORDS: Record<string, string> = {
  "pretend-play": "pretend play",
  "gross-motor": "running around",
  active: "high-energy play",
  obstacle: "obstacle courses",
  silly: "silly stuff",
  games: "games",
  competition: "friendly competition",
  mission: "missions",
  calm: "calm, cozy stuff",
  science: "science",
  experiment: "experiments",
  building: "building things",
  art: "art",
  nature: "nature",
  "outdoor-play": "playing outside",
  "car-friendly": "car games",
  "stuffed-animals": "stuffed animals",
  "fine-motor": "hands-on stuff",
};
export function humanTag(t: string): string {
  return TAG_WORDS[t] ?? t.replace(/-/g, " ");
}

export function formatMinutes(m: number): string {
  if (m < 60) return `${m} minutes`;
  const h = m / 60;
  return Number.isInteger(h) ? `${h} hour${h > 1 ? "s" : ""}` : `${h.toFixed(1)} hours`;
}

function why(c: Candidate): string {
  const sorted = [...c.reasons].sort((a, b) => b.weight - a.weight);
  const picked = sorted.slice(0, 2).map((r) => r.text);
  return picked.join(" ") || "A solid pick for right now.";
}

/** Picks the best `count` quests, keeping them different from each other. */
export function recommend(pool: Quest[], state: EngineState, req: EngineRequest): RankedQuest[] {
  const count = req.count ?? 3;
  const cands = filterAndScore(pool, state, req).sort((a, b) => b.score - a.score);
  const picked: Candidate[] = [];
  while (picked.length < count && cands.length) {
    let best = -1;
    let bestScore = -Infinity;
    const needAnywhere = picked.length === count - 1 && picked.every((p) => p.quest.kind === "place");
    for (let i = 0; i < cands.length; i++) {
      const c = cands[i];
      if (needAnywhere && c.quest.kind === "place" && cands.some((x) => x.quest.kind === "anywhere")) continue;
      let s = c.score;
      for (const p of picked) {
        if (p.quest.category === c.quest.category) s -= 0.35;
        if (p.quest.setting === c.quest.setting && c.quest.setting !== "either") s -= 0.12;
        if (p.quest.kind === "place" && c.quest.kind === "place") s -= 0.25;
        const shared = p.quest.tags.filter((t) => c.quest.tags.includes(t)).length;
        s -= shared * 0.05;
      }
      if (s > bestScore) {
        bestScore = s;
        best = i;
      }
    }
    if (best < 0) break;
    picked.push(cands.splice(best, 1)[0]);
  }
  return picked.map((c) => toRanked(c));
}

function toRanked(c: Candidate): RankedQuest {
  const q = c.quest;
  const placeKey = c.place ? `${q.key}@${c.place.id}` : q.key;
  const steps = c.place
    ? [{ title: "Getting there", text: `Head to ${c.place.name}${c.place.address ? `, ${c.place.address}` : ""}. It's ${c.place.distanceMiles.toFixed(1)} miles away (about ${c.travel} min, estimated).`, tip: c.place.openingHours ? `Listed hours: ${c.place.openingHours}. Double-check before you go.` : "Hours aren't listed. Check before you go." }, ...q.steps]
    : q.steps;
  return { ...q, key: placeKey, place: c.place, steps, why: why(c), score: Math.round(c.score * 1000) / 1000 };
}

/** "I'M BORED. FIX IT." defaults: the family's saved preferences plus what the clock and sky say. */
export function boredRequest(h: Household, opts: { now: Date; seed: number; weather?: Weather; places?: EngineRequest["places"]; minutes?: number; allowPremium: boolean; hiddenKeys?: string[]; excludeKeys?: string[] }): EngineRequest {
  const kids = children(h).map((k) => k.age ?? 6);
  const youngest = kids.length ? Math.min(...kids) : undefined;
  const flags = weatherFlags(opts.weather);
  const minutes = opts.minutes ?? defaultMinutes(opts.now);
  return {
    minutes,
    budget: h.budget,
    participants: [],
    setting: flags && !flags.outdoorOK && !flags.rain ? "indoor" : h.setting,
    energy: inferEnergy(opts.now, youngest),
    radiusMiles: h.radiusMiles,
    mode: "bored",
    seed: opts.seed,
    now: opts.now,
    weather: opts.weather,
    places: opts.places,
    hasLocation: Boolean(h.location),
    allowPremium: opts.allowPremium,
    hiddenKeys: opts.hiddenKeys,
    excludeKeys: opts.excludeKeys,
  };
}

/** How long until the next meal or bedtime, roughly: what a bored afternoon actually has. */
export function defaultMinutes(now: Date): number {
  const h = now.getHours();
  if (h >= 19) return 30;
  if (h >= 16) return 60;
  if (h >= 13) return 90;
  if (h >= 11) return 60;
  return 90;
}

export function placeIdeaLabel(q: Quest): string | undefined {
  if (q.kind !== "place" || q.place) return undefined;
  return `Idea: find a ${PLACE_LABEL[q.placeKind!]} near you`;
}
