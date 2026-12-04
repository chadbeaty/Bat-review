import type { NextRequest } from "next/server";
import { z } from "zod";
import { env, features } from "@/lib/env";
import { writeBrief } from "@/lib/ai/briefing";
import { dailyFacts, factsHash, weeklyFacts } from "@/lib/briefFacts";
import { nowIn, weekStart } from "@/lib/dates";
import { loadHousehold } from "@/lib/server/household";
import { clientKey, rateLimit, tooMany } from "@/lib/server/ratelimit";
import { serverSupabase } from "@/lib/supabase/server";

/*
  Daily and weekly briefings for signed-in households. The facts are read from the database under the user's own
  session (never taken from the request), written by AI when it's available and allowed, and cached per household,
  kind and date: a briefing is only rewritten when its facts change, and at most a few times a day.
*/

const Body = z.object({
  householdId: z.string().uuid(),
  kind: z.enum(["daily", "weekly"]),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function POST(req: NextRequest) {
  if (!rateLimit(clientKey(req, "brief"), 30, 60_000)) return tooMany();
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  const sb = await serverSupabase();
  if (!sb) return Response.json({ error: "Cloud sync isn't set up." }, { status: 503 });
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  const hid = body.householdId;
  const h = await loadHousehold(sb, hid);
  if (!h) return Response.json({ error: "That household isn't yours." }, { status: 403 });

  const now = nowIn(h.household.timezone);
  const share = h.prefs?.ai_uses_household_context !== false;
  const forDate = body.kind === "daily" ? now.date : (body.from && body.from >= weekStart(now.date) ? body.from : now.date);
  const facts = body.kind === "daily" ? dailyFacts(h.snap, now.date, auth.user.id, share) : weeklyFacts(h.snap, forDate, auth.user.id, share);
  const hash = factsHash(facts);

  const { data: cached } = await sb.from("briefings").select("*").eq("household_id", hid).eq("kind", body.kind).eq("for_date", forDate).maybeSingle();
  if (cached && cached.facts_hash === hash) return Response.json({ body: cached.body, provider: cached.provider, cached: true });

  const pref = h.prefs?.briefing ?? "daily";
  const wanted = pref === "daily_weekly" || pref === body.kind || (pref === "daily" && body.kind === "daily");
  let useAi = features.ai && wanted && rateLimit(`brief-ai:${hid}:${body.kind}:${forDate}`, 4, 24 * 60 * 60_000);
  if (useAi) {
    const { data, error } = await sb.rpc("consume_ai_request", { hid, quota: env.AI_FREE_MONTHLY_CAPTURES });
    const row = Array.isArray(data) ? data[0] : data;
    if (error || !row?.allowed) useAi = false;
  }
  const out = await writeBrief(facts, useAi);
  if (useAi) {
    await sb.rpc("record_ai_usage", {
      hid, p_purpose: `briefing_${body.kind}`, p_provider: out.provider, p_model: out.model, p_input_tokens: out.usage.input,
      p_output_tokens: out.usage.output, p_cost_usd: out.usage.costUsd, p_latency_ms: 0, p_outcome: out.outcome,
    });
  }
  // Cache AI-written text; the on-device version is cheap to recompute and isn't stored over an AI one.
  if (out.provider !== "local" || !cached) {
    const row = { household_id: hid, kind: body.kind, for_date: forDate, body: out.body, facts_hash: hash, provider: out.provider, model: out.model };
    if (cached) await sb.from("briefings").update(row).eq("id", cached.id);
    else await sb.from("briefings").insert(row);
  }
  return Response.json({ body: out.body, provider: out.provider, cached: false });
}
