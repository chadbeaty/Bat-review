import type { NextRequest } from "next/server";
import { z } from "zod";
import { env, features } from "@/lib/env";
import { stripe } from "@/lib/billing/stripe";
import { serverSupabase } from "@/lib/supabase/server";
import { clientKey, rateLimit, tooMany } from "@/lib/server/ratelimit";

export async function GET() {
  return Response.json({ enabled: features.stripe });
}

/** Starts a Stripe Checkout for Sidequest Plus ($4.99/month or the yearly price). */
export async function POST(req: NextRequest) {
  if (!features.stripe) return Response.json({ error: "Billing isn't set up yet." }, { status: 503 });
  if (!rateLimit(clientKey(req, "checkout"), 5, 60_000)) return tooMany();
  const body = z.object({ interval: z.enum(["month", "year"]) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Bad request." }, { status: 400 });
  const sb = await serverSupabase();
  const { data } = (await sb?.auth.getUser()) ?? { data: { user: null } };
  if (!sb || !data.user) return Response.json({ error: "Sign-in needed." }, { status: 401 });
  const price = body.data.interval === "year" ? (env.STRIPE_PRICE_YEARLY ?? env.STRIPE_PRICE_MONTHLY) : env.STRIPE_PRICE_MONTHLY;
  const { data: sub } = await sb.from("subscriptions").select("stripe_customer_id").eq("user_id", data.user.id).maybeSingle();
  const origin = env.NEXT_PUBLIC_SITE_URL ?? req.nextUrl.origin;
  try {
    const session = await stripe<{ url: string }>("checkout/sessions", {
      mode: "subscription",
      "line_items[0][price]": price,
      "line_items[0][quantity]": "1",
      success_url: `${origin}/upgrade?done=1`,
      cancel_url: `${origin}/upgrade`,
      client_reference_id: data.user.id,
      customer: sub?.stripe_customer_id ?? undefined,
      customer_email: sub?.stripe_customer_id ? undefined : (data.user.email ?? undefined),
      "metadata[user_id]": data.user.id,
      "subscription_data[metadata][user_id]": data.user.id,
      allow_promotion_codes: "true",
    });
    return Response.json({ url: session.url });
  } catch (e) {
    console.error("checkout failed", e);
    return Response.json({ error: "Checkout failed." }, { status: 502 });
  }
}
