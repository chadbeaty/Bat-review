import type { NextRequest } from "next/server";
import { z } from "zod";
import { env, features } from "@/lib/env";
import { parseCapture } from "@/lib/ai/provider";
import type { CaptureContext } from "@/lib/ai/schema";
import { nowIn } from "@/lib/dates";
import { clientKey, rateLimit, tooMany } from "@/lib/server/ratelimit";
import { serverSupabase } from "@/lib/supabase/server";

/*
  The Brain's only server endpoint. Signed-in households: membership is checked by the database (consume_ai_request
  raises for non-members), the monthly AI allowance is enforced there, and usage is logged. The household context
  sent to the model is read from the database under the user's own session, not taken from the request.
  Demo visitors (no account): on-device parser only unless DEMO_AI=1, with a tight per-IP limit.
*/

const Body = z.object({
  input: z.string().trim().min(1).max(2000),
  householdId: z.string().uuid().optional(),
  demoContext: z
    .object({
      me: z.string().max(40).optional(),
      partner: z.string().max(40).optional(),
      timezone: z.string().max(64).optional(),
      people: z.array(z.object({ name: z.string().max(40), kind: z.enum(["child", "adult", "pet"]), age: z.number().int().min(0).max(120).nullish() })).max(12).optional(),
    })
    .optional(),
});

function ageFrom(birthdate: string | null, today: string): number | null {
  if (!birthdate) return null;
  const [by, bm, bd] = birthdate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

export async function POST(req: NextRequest) {
  if (!rateLimit(clientKey(req, "brain"), 30, 60_000)) return tooMany();
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return Response.json({ error: "Tell TwoFold something first (up to 2,000 characters)." }, { status: 400 });
  }

  // Signed-in household.
  if (body.householdId) {
    const sb = await serverSupabase();
    if (!sb) return Response.json({ error: "Cloud sync isn't set up." }, { status: 503 });
    const { data: auth } = await sb.auth.getUser();
    if (!auth.user) return Response.json({ error: "Please sign in again." }, { status: 401 });
    const hid = body.householdId;
    const [{ data: household }, { data: members }, { data: people }, { data: prefs }] = await Promise.all([
      sb.from("households").select("id, timezone").eq("id", hid).maybeSingle(),
      sb.from("household_members").select("user_id, display_name").eq("household_id", hid),
      sb.from("household_people").select("name, kind, birthdate").eq("household_id", hid).is("deleted_at", null),
      sb.from("household_preferences").select("ai_uses_household_context").eq("household_id", hid).maybeSingle(),
    ]);
    if (!household) return Response.json({ error: "That household isn't yours." }, { status: 403 });
    const now = nowIn(household.timezone);
    const share = prefs?.ai_uses_household_context !== false;
    const ctx: CaptureContext = {
      today: now.date,
      now: now.time,
      weekday: now.weekday,
      me: share ? members?.find((m) => m.user_id === auth.user!.id)?.display_name : null,
      partner: share ? members?.find((m) => m.user_id !== auth.user!.id)?.display_name : null,
      people: share ? (people ?? []).map((p) => ({ name: p.name, kind: p.kind, age: ageFrom(p.birthdate, now.date) })) : [],
    };

    let useAi = features.ai;
    let allowance: { used: number; monthly_quota: number } | null = null;
    if (useAi) {
      if (!rateLimit(`brain-ai:${auth.user.id}`, 20, 60_000)) return tooMany();
      const { data, error } = await sb.rpc("consume_ai_request", { hid, quota: env.AI_FREE_MONTHLY_CAPTURES });
      if (error) return Response.json({ error: "That household isn't yours." }, { status: 403 });
      const row = Array.isArray(data) ? data[0] : data;
      allowance = row;
      if (!row?.allowed) useAi = false; // over the monthly AI allowance: the on-device Brain still works
    }
    const out = await parseCapture(body.input, ctx, { useAi });
    if (features.ai) {
      await sb.rpc("record_ai_usage", {
        hid,
        p_purpose: "capture",
        p_provider: out.provider,
        p_model: out.model,
        p_input_tokens: out.usage.input,
        p_output_tokens: out.usage.output,
        p_cost_usd: out.usage.costUsd,
        p_latency_ms: out.latencyMs,
        p_outcome: useAi ? out.outcome : "limited",
      });
    }
    return Response.json({
      result: out.result,
      provider: out.provider,
      model: out.model,
      fellBack: out.outcome === "fallback",
      allowance: allowance ? { used: allowance.used, quota: allowance.monthly_quota, limited: !useAi && features.ai } : null,
    });
  }

  // Demo visitors.
  const demoAi = features.ai && env.DEMO_AI === "1" && rateLimit(clientKey(req, "brain-demo-ai"), 8, 60 * 60_000);
  const now = nowIn(body.demoContext?.timezone ?? "America/Chicago");
  const ctx: CaptureContext = {
    today: now.date,
    now: now.time,
    weekday: now.weekday,
    me: body.demoContext?.me ?? null,
    partner: body.demoContext?.partner ?? null,
    people: body.demoContext?.people ?? [],
  };
  const out = await parseCapture(body.input, ctx, { useAi: demoAi });
  return Response.json({ result: out.result, provider: out.provider, model: out.model, fellBack: out.outcome === "fallback", allowance: null });
}
