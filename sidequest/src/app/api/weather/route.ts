import type { NextRequest } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
import { openMeteo } from "@/lib/weather/openmeteo";
import { clientKey, rateLimit, tooMany } from "@/lib/server/ratelimit";

const Q = z.object({ lat: z.coerce.number().min(-90).max(90), lon: z.coerce.number().min(-180).max(180) });

export async function GET(req: NextRequest) {
  if (env.WEATHER_PROVIDER === "none") return Response.json({ error: "Weather is switched off." }, { status: 503 });
  if (!rateLimit(clientKey(req, "weather"), 30, 60_000)) return tooMany();
  const q = Q.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!q.success) return Response.json({ error: "Bad coordinates." }, { status: 400 });
  try {
    const w = await openMeteo(Math.round(q.data.lat * 100) / 100, Math.round(q.data.lon * 100) / 100);
    return Response.json(w, { headers: { "cache-control": "private, max-age=900" } });
  } catch (e) {
    console.error("weather failed", e);
    return Response.json({ error: "Weather is unavailable right now." }, { status: 502 });
  }
}
