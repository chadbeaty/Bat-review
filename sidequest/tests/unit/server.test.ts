import { afterEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { findPlaces } from "@/lib/places";
import { checkSafety } from "@/lib/ai/safety";
import { toQuest, type AiQuest } from "@/lib/ai/schema";
import { AiRequestSchema, buildUserPrompt } from "@/lib/ai/prompts";
import { verifyStripeSignature } from "@/lib/billing/stripe";
import { costUsd } from "@/lib/ai/provider";

afterEach(() => vi.unstubAllGlobals());

describe("places from OpenStreetMap", () => {
  it("keeps only named, public places with the fields the map has, nearest first, never invented", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        elements: [
          { type: "node", id: 1, lat: 41.9, lon: -87.6, tags: { leisure: "playground", name: "Far Playground" } },
          { type: "way", id: 2, center: { lat: 41.881, lon: -87.631 }, tags: { leisure: "playground", name: "Near Playground", opening_hours: "06:00-22:00", "addr:housenumber": "10", "addr:street": "Elm St" } },
          { type: "node", id: 3, lat: 41.882, lon: -87.632, tags: { leisure: "playground" } },
          { type: "node", id: 4, lat: 41.883, lon: -87.633, tags: { leisure: "playground", name: "Private Yard", access: "private" } },
          { type: "node", id: 5, lat: 41.884, lon: -87.634, tags: { amenity: "library", name: "Main Library", fee: "no", website: "example.org/library" } },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const r = await findPlaces(41.88, -87.63, 5, ["playground", "library"]);
    expect(r.provider).toBe("openstreetmap");
    expect(r.byKind.playground?.map((p) => p.name)).toEqual(["Near Playground", "Far Playground"]);
    const near = r.byKind.playground![0];
    expect(near.openingHours).toBe("06:00-22:00");
    expect(near.address).toBe("10 Elm St");
    expect(near.sourceUrl).toBe("https://www.openstreetmap.org/way/2");
    expect(r.byKind.playground![1].openingHours).toBeUndefined();
    expect(r.byKind.playground![1].address).toBeUndefined();
    expect(r.byKind.library?.[0]).toMatchObject({ name: "Main Library", fee: "free", website: "https://example.org/library" });
    // The query asks only for named places within the radius.
    const init = (fetchMock.mock.calls as unknown[][])[0][1] as RequestInit;
    const q = decodeURIComponent(String(init.body));
    expect(q).toContain("[bbox:41.8075,-87.7273,41.9525,-87.5327]");
    expect(q).toContain('nwr["leisure"="playground"]["name"];');
  });
});

const aiQuest = (over: Partial<AiQuest> = {}): AiQuest => ({
  title: "Sock Puppet Talk Show",
  tagline: "Host a talk show where every guest is a sock.",
  category: "creative",
  tags: ["Pretend Play", "silly"],
  difficulty: "easy",
  minutes_min: 20,
  minutes_max: 40,
  cost_min_usd: 0,
  cost_max_usd: 0,
  setting: "indoor",
  energy: "medium",
  age_min: 3,
  age_max: 10,
  supplies: ["Clean socks", "Markers"],
  steps: [
    { title: "Make guests", text: "Draw faces on socks.", tip: "" },
    { title: "", text: "Interview each sock about its favorite foot.", tip: "Do voices." },
  ],
  safety: [],
  why_it_fits: "Quick, free and silly for a 4-year-old.",
  ...over,
});

describe("AI quest checks", () => {
  it("converts a good AI quest into an 'anywhere' quest with clean tags", () => {
    const q = toQuest(aiQuest(), "family")!;
    expect(q.source).toBe("ai");
    expect(q.kind).toBe("anywhere");
    expect(q.place).toBeUndefined();
    expect(q.tags).toEqual(["pretend-play", "silly"]);
    expect(q.key).toMatch(/^ai:[0-9a-f]{16}$/);
    expect(checkSafety(q, 4).ok).toBe(true);
  });

  it("rejects flames, blades, chemicals and heights", () => {
    for (const text of ["Light a candle and tell stories", "Carve it with a knife", "Mix bleach and water", "Climb the tree to the top"]) {
      const q = toQuest(aiQuest({ steps: [{ title: "", text, tip: "" }, { title: "", text: "Clean up.", tip: "" }] }), "family")!;
      expect(checkSafety(q, 5).ok).toBe(false);
    }
  });

  it("allows butter knives, and adds missing water/oven safety lines", () => {
    const q = toQuest(aiQuest({ steps: [{ title: "", text: "Spread jam with a butter knife.", tip: "" }, { title: "", text: "Float boats in the bath tub.", tip: "" }] }), "family")!;
    const r = checkSafety(q, 4);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.quest.safety.join(" ")).toMatch(/arm's reach/);
  });

  it("drops quests aimed above the youngest child", () => {
    const q = toQuest(aiQuest({ age_min: 7 }), "family")!;
    expect(checkSafety(q, 4).ok).toBe(false);
  });

  it("never sends names or location to the AI", () => {
    const r = AiRequestSchema.parse({ minutes: 60, budget: "10", setting: "either", energy: "any", kidAges: [4, 7], adults: 1, likes: ["art"], dislikes: [], name: "Maya", lat: 41.9, location: "Evanston" });
    const prompt = buildUserPrompt(r);
    expect(prompt).not.toMatch(/Maya|Evanston|41\.9/);
    expect(prompt).toContain('"kids_ages":[4,7]');
  });

  it("prices AI calls", () => {
    expect(costUsd("claude-haiku-5-5", { inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 0 })).toBeCloseTo(0.1);
    expect(costUsd("claude-opus-5-5", { inputTokens: 1000, outputTokens: 2000, cacheReadTokens: 0 })).toBeCloseTo(0.044);
  });
});

describe("Stripe webhook signatures", () => {
  it("accepts a valid signature and rejects tampering or stale ones", () => {
    const secret = "whsec_test";
    const payload = '{"type":"customer.subscription.updated"}';
    const t = Math.floor(Date.now() / 1000);
    const sig = createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
    expect(verifyStripeSignature(payload, `t=${t},v1=${sig}`, secret)).toBe(true);
    expect(verifyStripeSignature(payload + " ", `t=${t},v1=${sig}`, secret)).toBe(false);
    expect(verifyStripeSignature(payload, `t=${t - 1000},v1=${sig}`, secret)).toBe(false);
    expect(verifyStripeSignature(payload, null, secret)).toBe(false);
  });
});

describe("places from Geoapify", () => {
  it("maps Geoapify results to verified places without adding anything", async () => {
    vi.resetModules();
    vi.stubEnv("GEOAPIFY_API_KEY", "test-key");
    const fetchMock = vi.fn(async () =>
      Response.json({
        features: [
          { properties: { name: "Maple Playground", lat: 41.881, lon: -87.631, address_line2: "10 Elm St, Chicago", place_id: "abc", datasource: { raw: { osm_type: "w", osm_id: 42 } } } },
          { properties: { lat: 41.882, lon: -87.632 } },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { findPlaces: find } = await import("@/lib/places");
    const r = await find(41.88, -87.63, 5, ["playground"]);
    expect(r.provider).toBe("geoapify");
    expect(r.byKind.playground).toHaveLength(1);
    expect(r.byKind.playground![0]).toMatchObject({ name: "Maple Playground", address: "10 Elm St, Chicago", sourceUrl: "https://www.openstreetmap.org/way/42" });
    expect(r.byKind.playground![0].openingHours).toBeUndefined();
    expect(String((fetchMock.mock.calls as unknown[][])[0][0])).toContain("categories=leisure.playground");
    vi.unstubAllEnvs();
  });
});
