import type { NextRequest } from "next/server";
import { z } from "zod";
import { clientKey, rateLimit, tooMany } from "@/lib/server/ratelimit";

/*
  Town / ZIP search and "what's this place called" for the location step.
  Search: Open-Meteo geocoding (free, no key). Reverse labels: OpenStreetMap Nominatim, within its usage policy
  (identified user agent, cached, low volume). Coordinates are rounded to ~1 km before any lookup.
*/

const UA = "Sidequest/0.1 (family activity app; beta)";
const Search = z.object({ q: z.string().trim().min(2).max(80) });
const Reverse = z.object({ lat: z.coerce.number().min(-90).max(90), lon: z.coerce.number().min(-180).max(180) });

type OMResult = { name: string; latitude: number; longitude: number; admin1?: string; country_code?: string; postcodes?: string[] };

export async function GET(req: NextRequest) {
  if (!rateLimit(clientKey(req, "geocode"), 20, 60_000)) return tooMany();
  const params = Object.fromEntries(req.nextUrl.searchParams);

  const rev = Reverse.safeParse(params);
  if (rev.success && params.lat) {
    const lat = Math.round(rev.data.lat * 100) / 100;
    const lon = Math.round(rev.data.lon * 100) / 100;
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=12&lat=${lat}&lon=${lon}`, {
        headers: { "user-agent": UA, "accept-language": "en" },
        next: { revalidate: 604800 },
        signal: AbortSignal.timeout(6000),
      });
      const body = res.ok ? ((await res.json()) as { address?: Record<string, string> }) : {};
      const a = body.address ?? {};
      const town = a.city ?? a.town ?? a.village ?? a.suburb ?? a.county;
      const label = [town, a.state].filter(Boolean).join(", ");
      return Response.json({ label: label || "Near you" });
    } catch {
      return Response.json({ label: "Near you" });
    }
  }

  const s = Search.safeParse(params);
  if (!s.success) return Response.json({ error: "Type a town or ZIP." }, { status: 400 });
  const isZip = /^\d{5}$/.test(s.data.q);
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=${encodeURIComponent(s.data.q)}${isZip ? "&countryCode=US" : ""}`;
    const res = await fetch(url, { next: { revalidate: 604800 }, signal: AbortSignal.timeout(6000) });
    const body = res.ok ? ((await res.json()) as { results?: OMResult[] }) : {};
    const results = (body.results ?? []).map((r) => ({
      label: [r.name, r.admin1, r.country_code && r.country_code !== "US" ? r.country_code : undefined].filter(Boolean).join(", "),
      lat: Math.round(r.latitude * 100) / 100,
      lon: Math.round(r.longitude * 100) / 100,
    }));
    return Response.json({ results });
  } catch {
    return Response.json({ results: [] });
  }
}
