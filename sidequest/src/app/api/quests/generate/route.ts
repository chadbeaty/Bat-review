import type { NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { features } from "@/lib/env";
import { AiRequestSchema, SYSTEM, buildUserPrompt, type AiRequest } from "@/lib/ai/prompts";
import { costUsd, getProvider } from "@/lib/ai/provider";
import { toQuest } from "@/lib/ai/schema";
import { checkSafety } from "@/lib/ai/safety";
import { recommend } from "@/lib/engine/engine";
import { HouseholdSchema } from "@/lib/household";
import { LIBRARY } from "@/lib/quests/library";
import { buildHunt } from "@/lib/quests/hunt";
import type { Quest } from "@/lib/quests/types";
import { serverSupabase } from "@/lib/supabase/server";
import { clientKey, rateLimit, tooMany } from "@/lib/server/ratelimit";

/*
  POST /api/quests/generate: AI-written quests, server-side only (the API key never reaches the phone).
  Order of operations: validate → rate limit → monthly allowance (database) → cache → provider → strict schema
  check → safety rules → log tokens and cost → respond. If AI is off, over budget on errors, or anything fails,
  the family still gets good quests from the hand-written library, labeled as such (fallback: true).
*/

export const maxDuration = 60;

const cache = new Map<string, { at: number; quests: Quest[] }>();
const CACHE_MS = 60 * 60_000;

function cacheKey(r: AiRequest) {
  const norm = { ...r, likes: [...r.likes].sort(), dislikes: [...r.dislikes].sort(), avoidTitles: [...r.avoidTitles].sort(), weather: r.weather ? { c: r.weather.condition, t: Math.round(r.weather.tempF / 10) } : null };
  return createHash("sha256").update(JSON.stringify(norm)).digest("hex");
}

function libraryFallback(r: AiRequest): Quest[] {
  if (r.template === "scavenger") return [buildHunt({ where: "house", theme: "mixed", items: 10, ages: r.kidAges.length ? r.kidAges.map((a) => Math.max(2, a)) : [6], seed: Date.now() % 1e9 })];
  const household = HouseholdSchema.parse({
    id: "fallback",
    members: [{ id: "a", kind: "adult" }, ...r.kidAges.map((age, i) => ({ id: `k${i}`, kind: "child", age }))],
    budget: r.budget,
    radiusMiles: 0,
    updatedAt: new Date().toISOString(),
  });
  const avoid = new Set(r.avoidTitles);
  return recommend(
    LIBRARY.filter((q) => !avoid.has(q.title)),
    { household, events: [], ratings: [] },
    { minutes: r.minutes, budget: r.budget, participants: [], setting: r.template === "indoor" ? "indoor" : r.setting, energy: r.energy, radiusMiles: 0, mode: "custom", seed: Date.now() % 1e9, now: new Date(), hasLocation: false, allowPremium: true },
  );
}

export async function POST(req: NextRequest) {
  if (!rateLimit(clientKey(req, "ai"), 8, 60_000)) return tooMany();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  const parsed = AiRequestSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Bad request." }, { status: 400 });
  const r = parsed.data;
  const youngest = r.kidAges.length ? Math.min(...r.kidAges) : undefined;

  const provider = getProvider();
  if (!provider) return Response.json({ quests: libraryFallback(r), fallback: true, source: "library" });

  // Accounts and allowance (when the database is connected). Without it, only the IP rate limit applies.
  const sb = await serverSupabase();
  let userId: string | null = null;
  if (sb) {
    const { data } = await sb.auth.getUser();
    userId = data.user?.id ?? null;
    if (!userId) return Response.json({ error: "Sign-in needed." }, { status: 401 });
    if (!rateLimit(`ai-user:${userId}`, 6, 60_000)) return tooMany();
  }

  const key = cacheKey(r);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    await sb?.rpc("log_ai_generation", { p_provider: provider.name, p_model: provider.model, p_template: r.template, p_input_tokens: 0, p_output_tokens: 0, p_cost_usd: 0, p_latency_ms: 0, p_cache_hit: true, p_status: "ok" });
    return Response.json({ quests: hit.quests, fallback: false, source: "cache" });
  }

  if (sb) {
    const { data: allowance, error } = await sb.rpc("consume_ai_generation", { n: 1, beta: features.betaAllAccess });
    const row = Array.isArray(allowance) ? allowance[0] : allowance;
    if (error) console.error("allowance check failed", error.message);
    else if (row && !row.allowed) {
      await sb.rpc("log_ai_generation", { p_provider: provider.name, p_model: provider.model, p_template: r.template, p_input_tokens: 0, p_output_tokens: 0, p_cost_usd: 0, p_latency_ms: 0, p_cache_hit: false, p_status: "blocked", p_error: "monthly allowance used" });
      return Response.json({ error: "Monthly AI allowance used.", used: row.used, quota: row.quota }, { status: 402 });
    }
  }

  const started = Date.now();
  try {
    const out = await provider.generate(SYSTEM, buildUserPrompt(r), r.template === "scavenger" || r.template === "places" ? 1 : 3);
    const quests: Quest[] = [];
    const rejected: string[] = [];
    for (const a of out.quests) {
      const q = toQuest(a, r.template);
      if (!q) {
        rejected.push("schema");
        continue;
      }
      const safe = checkSafety(q, youngest);
      if (safe.ok) quests.push(safe.quest);
      else rejected.push(safe.reason);
    }
    const cost = costUsd(out.model, out.usage);
    const status = quests.length ? "ok" : "fallback";
    await sb?.rpc("log_ai_generation", {
      p_provider: out.provider,
      p_model: out.model,
      p_template: r.template,
      p_input_tokens: out.usage.inputTokens,
      p_output_tokens: out.usage.outputTokens,
      p_cost_usd: cost,
      p_latency_ms: Date.now() - started,
      p_cache_hit: false,
      p_status: status,
      p_error: rejected.length ? `rejected: ${rejected.join(", ")}` : null,
    });
    if (!quests.length) return Response.json({ quests: libraryFallback(r), fallback: true, source: "library" });

    cache.set(key, { at: Date.now(), quests });
    if (cache.size > 300) cache.delete(cache.keys().next().value!);

    // Keep a copy for admin review and sharing (the family's own row; RLS-protected).
    if (sb && userId) {
      void (async () => {
        for (const q of quests) {
          const { data: row } = await sb.from("quests").upsert({ quest_key: q.key, source: "ai", title: q.title, category: q.category, content: q, created_by: userId }, { onConflict: "quest_key", ignoreDuplicates: true }).select("id").maybeSingle();
          if (row?.id) await sb.from("quest_steps").insert(q.steps.map((s, i) => ({ quest_id: row.id, position: i, title: s.title ?? null, body: s.text, tip: s.tip ?? null })));
        }
      })().catch(() => {});
    }
    return Response.json({ quests, fallback: false, source: "ai" });
  } catch (e) {
    const message = e instanceof Error ? e.message : "unknown";
    console.error("ai generation failed", message);
    await sb?.rpc("log_ai_generation", { p_provider: provider.name, p_model: provider.model, p_template: r.template, p_input_tokens: 0, p_output_tokens: 0, p_cost_usd: 0, p_latency_ms: Date.now() - started, p_cache_hit: false, p_status: "error", p_error: message.slice(0, 500) });
    return Response.json({ quests: libraryFallback(r), fallback: true, source: "library" });
  }
}
