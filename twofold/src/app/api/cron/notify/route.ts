import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import webpush from "web-push";
import { env, features } from "@/lib/env";
import type { MemberPrefs } from "@/lib/data/types";
import { planNotifications, type Outgoing } from "@/lib/notify";
import { loadHousehold } from "@/lib/server/household";

/*
  The notification job. A scheduler calls it every 10 minutes with the CRON_SECRET. For each household it works out
  which alerts fell due since the last runs (planNotifications), then sends each one once per person and channel:
  in the app, as a push to their devices (outside quiet hours), and by email if they asked for it.
*/

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const WINDOW_MS = 35 * 60_000; // overlaps the 10-minute schedule; de-duplication makes repeats harmless

function authorized(req: NextRequest) {
  const got = req.headers.get("authorization") ?? "";
  return Boolean(env.CRON_SECRET) && got === `Bearer ${env.CRON_SECRET}`;
}

/** Records a delivery; false if it was already sent. */
async function claim(sb: SupabaseClient, userId: string, key: string, channel: "push" | "email" | "in_app") {
  const { data, error } = await sb.from("notification_deliveries").upsert({ user_id: userId, key, channel }, { onConflict: "user_id,key,channel", ignoreDuplicates: true }).select("key");
  return !error && (data?.length ?? 0) > 0;
}

async function run() {
  if (!features.jobs) return Response.json({ error: "Notifications aren't set up (CRON_SECRET and SUPABASE_SERVICE_ROLE_KEY)." }, { status: 503 });
  const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  if (features.push) webpush.setVapidDetails(env.VAPID_SUBJECT || "mailto:notifications@example.com", env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, env.VAPID_PRIVATE_KEY!);
  const until = new Date();
  const since = new Date(until.getTime() - WINDOW_MS);
  const stats = { households: 0, inApp: 0, push: 0, email: 0, failed: 0 };
  const emails = new Map<string, string | null>();

  for (let page = 0; page < 50; page++) {
    const { data: households } = await sb.from("households").select("id").order("created_at").range(page * 200, page * 200 + 199);
    if (!households?.length) break;
    for (const { id } of households) {
      const h = await loadHousehold(sb, id);
      if (!h || !h.snap.members.length) continue;
      stats.households++;
      const { data: prefs } = await sb.from("household_member_preferences").select("*").eq("household_id", id);
      const plan = planNotifications(h.snap, (prefs ?? []) as MemberPrefs[], since, until);
      for (const o of plan) await deliver(sb, id, o, (prefs ?? []) as MemberPrefs[], stats, emails);
    }
    if (households.length < 200) break;
  }
  await sb.from("notification_deliveries").delete().lt("sent_at", new Date(Date.now() - 60 * 86_400_000).toISOString());
  return Response.json({ ok: true, ...stats });
}

async function deliver(sb: SupabaseClient, hid: string, o: Outgoing, prefs: MemberPrefs[], stats: Record<string, number>, emails: Map<string, string | null>) {
  if (o.kind !== "briefing" && (await claim(sb, o.userId, o.key, "in_app"))) {
    await sb.from("notifications").insert({ household_id: hid, user_id: o.userId, kind: o.kind, title: o.title.slice(0, 200), body: o.body.slice(0, 500), link: o.url });
    stats.inApp++;
  }
  if (features.push && !o.quiet) {
    const { data: subs } = await sb.from("push_subscriptions").select("*").eq("user_id", o.userId);
    if (subs?.length && (await claim(sb, o.userId, o.key, "push"))) {
      const payload = JSON.stringify({ title: o.title, body: o.body, url: o.url, tag: o.key });
      for (const s of subs) {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 6 * 3600, urgency: o.kind === "briefing" ? "low" : "normal" });
          await sb.from("push_subscriptions").update({ last_ok_at: new Date().toISOString(), failures: 0 }).eq("id", s.id);
          stats.push++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          stats.failed++;
          // Gone for good (unsubscribed, app removed) or failing repeatedly: forget the device.
          if (code === 404 || code === 410 || s.failures >= 5) await sb.from("push_subscriptions").delete().eq("id", s.id);
          else await sb.from("push_subscriptions").update({ failures: s.failures + 1 }).eq("id", s.id);
        }
      }
    }
  }
  const p = prefs.find((x) => x.user_id === o.userId);
  if (features.email && p?.notify.email && (await claim(sb, o.userId, o.key, "email"))) {
    if (!emails.has(o.userId)) {
      const { data } = await sb.auth.admin.getUserById(o.userId);
      emails.set(o.userId, data.user?.email ?? null);
    }
    const to = emails.get(o.userId);
    if (to) {
      const site = env.NEXT_PUBLIC_SITE_URL ?? "";
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
        body: JSON.stringify({ from: env.EMAIL_FROM, to, subject: o.title.slice(0, 120), text: `${o.body}\n\n${site}${o.url}\n\nChange what TwoFold emails you in Settings.` }),
      }).catch(() => null);
      if (res?.ok) stats.email++;
      else stats.failed++;
    }
  }
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });
  return run();
}

export async function POST(req: NextRequest) {
  return GET(req);
}
