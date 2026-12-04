import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { env } from "@/lib/env";
import { buildIcs, type FeedRow } from "@/lib/ics";
import { clientKey, rateLimit, tooMany } from "@/lib/server/ratelimit";

/*
  The private calendar feed. A calendar app fetches this URL every so often; the token in it is the only key, so it's
  long and random, stored only as a hash, and can be replaced or turned off in Settings at any time.
*/

export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  if (!rateLimit(clientKey(req, "ics"), 60, 60_000)) return tooMany();
  const { token: raw } = await params;
  const token = raw.replace(/\.ics$/, "");
  if (!/^[0-9a-f]{48}$/.test(token)) return new Response("Not found", { status: 404 });
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return new Response("Not available", { status: 503 });
  const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.rpc("calendar_feed", { feed_token: token });
  if (error) return new Response("Try again later", { status: 502 });
  const rows = (data ?? []) as FeedRow[];
  if (!rows.length) {
    // Revoked, unknown, or simply empty: an empty calendar either way, so the link reveals nothing.
    return new Response(buildIcs([], { name: "TwoFold", tz: "UTC", host: req.nextUrl.host }), { headers: headers() });
  }
  const ics = buildIcs(rows, { name: `${rows[0].household_name} · TwoFold`, tz: rows[0].household_tz, host: req.nextUrl.host });
  return new Response(ics, { headers: headers() });
}

function headers() {
  return {
    "content-type": "text/calendar; charset=utf-8",
    "content-disposition": 'inline; filename="twofold.ics"',
    "cache-control": "private, max-age=300",
    "referrer-policy": "no-referrer",
    "x-robots-tag": "noindex",
  };
}
