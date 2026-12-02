import type { NextRequest } from "next/server";
import { env, features } from "@/lib/env";
import { verifyStripeSignature } from "@/lib/billing/stripe";
import { serviceSupabase } from "@/lib/supabase/server";

/*
  Stripe webhook: the only writer of subscription status. Verifies the signature, then mirrors the subscription onto
  the user's row (service role, since webhooks have no user session). Point Stripe at /api/billing/webhook and send
  checkout.session.completed and customer.subscription.created/updated/deleted.
*/

type Sub = {
  id: string;
  customer: string;
  status: string;
  metadata?: { user_id?: string };
  items?: { data?: { price?: { recurring?: { interval?: string } }; current_period_end?: number }[] };
  current_period_end?: number;
};

const STATUS: Record<string, string> = { active: "active", trialing: "trialing", past_due: "past_due", canceled: "canceled", unpaid: "past_due", incomplete: "incomplete", incomplete_expired: "canceled", paused: "canceled" };

export async function POST(req: NextRequest) {
  if (!features.stripe || !env.STRIPE_WEBHOOK_SECRET) return Response.json({ error: "Billing isn't set up." }, { status: 503 });
  const payload = await req.text();
  if (!verifyStripeSignature(payload, req.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET)) return Response.json({ error: "Bad signature." }, { status: 400 });
  const sb = serviceSupabase();
  if (!sb) return Response.json({ error: "Database not configured." }, { status: 503 });
  const event = JSON.parse(payload) as { type: string; data: { object: Record<string, unknown> } };

  if (event.type === "checkout.session.completed") {
    const s = event.data.object as { client_reference_id?: string; customer?: string; subscription?: string };
    if (s.client_reference_id && s.customer) {
      await sb.from("subscriptions").upsert({ user_id: s.client_reference_id, stripe_customer_id: s.customer, stripe_subscription_id: s.subscription ?? null });
    }
  }

  if (event.type.startsWith("customer.subscription.")) {
    const sub = event.data.object as unknown as Sub;
    let userId = sub.metadata?.user_id;
    if (!userId) {
      const { data } = await sb.from("subscriptions").select("user_id").eq("stripe_customer_id", sub.customer).maybeSingle();
      userId = data?.user_id;
    }
    if (userId) {
      const status = STATUS[sub.status] ?? "canceled";
      const item = sub.items?.data?.[0];
      const periodEnd = item?.current_period_end ?? sub.current_period_end;
      const live = event.type !== "customer.subscription.deleted" && (status === "active" || status === "trialing" || status === "past_due");
      await sb.from("subscriptions").upsert({
        user_id: userId,
        plan: live ? "premium" : "free",
        status: event.type === "customer.subscription.deleted" ? "canceled" : status,
        billing_interval: item?.price?.recurring?.interval === "year" ? "year" : "month",
        stripe_customer_id: sub.customer,
        stripe_subscription_id: sub.id,
        current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
      });
    }
  }
  return Response.json({ received: true });
}
