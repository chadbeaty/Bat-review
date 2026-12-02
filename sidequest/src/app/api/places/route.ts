import type { NextRequest } from "next/server";
import { z } from "zod";
import { features } from "@/lib/env";
import { findPlaces } from "@/lib/places";
import { PLACE_KINDS } from "@/lib/quests/types";
import { clientKey, rateLimit, tooMany } from "@/lib/server/ratelimit";

const Q = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  radius: z.coerce.number().int().min(1).max(50),
  kinds: z
    .string()
    .max(300)
    .transform((s) => s.split(",").filter((k) => (PLACE_KINDS as readonly string[]).includes(k)) as (typeof PLACE_KINDS)[number][]),
});

export const maxDuration = 60;

/** Verified nearby places. `available: false` tells the app to label place quests as ideas instead. */
export async function GET(req: NextRequest) {
  if (!features.places) return Response.json({ available: false, byKind: {} });
  if (!rateLimit(clientKey(req, "places"), 12, 60_000)) return tooMany();
  const q = Q.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!q.success || !q.data.kinds.length) return Response.json({ error: "Bad request." }, { status: 400 });
  try {
    const r = await findPlaces(Math.round(q.data.lat * 100) / 100, Math.round(q.data.lon * 100) / 100, q.data.radius, q.data.kinds);
    return Response.json({ available: true, provider: r.provider, byKind: r.byKind }, { headers: { "cache-control": "private, max-age=3600" } });
  } catch (e) {
    const reason = e instanceof Error ? e.message.slice(0, 200) : "unknown";
    console.error("places failed", reason);
    return Response.json({ available: false, byKind: {}, reason });
  }
}
