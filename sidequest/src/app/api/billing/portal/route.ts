import type { NextRequest } from "next/server";
import { env, features } from "@/lib/env";
import { stripe } from "@/lib/billing/stripe";
import { serverSupabase } from "@/lib/supabase/server";

/** Opens Stripe's billing portal (cancel, change card, switch monthly/yearly). */
export async function POST(req: NextRequest) {
  if (!features.stripe) return Response.json({ error: "Billing isn't set up yet." }, { status: 503 });
  const sb = await serverSupabase();
  const { data } = (await sb?.auth.getUser()) ?? { data: { user: null } };
  if (!sb || !data.user) return Response.json({ error: "Sign-in needed." }, { status: 401 });
  const { data: sub } = await sb.from("subscriptions").select("stripe_customer_id").eq("user_id", data.user.id).maybeSingle();
  if (!sub?.stripe_customer_id) return Response.json({ error: "No billing account yet." }, { status: 404 });
  try {
    const portal = await stripe<{ url: string }>("billing_portal/sessions", { customer: sub.stripe_customer_id, return_url: `${env.NEXT_PUBLIC_SITE_URL ?? req.nextUrl.origin}/family` });
    return Response.json({ url: portal.url });
  } catch (e) {
    console.error("portal failed", e);
    return Response.json({ error: "Couldn't open billing." }, { status: 502 });
  }
}
