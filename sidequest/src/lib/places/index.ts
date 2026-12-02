import "server-only";
import { env } from "../env";
import { PLACE_KINDS, VerifiedPlaceSchema, type PlaceKind, type VerifiedPlace } from "../quests/types";

/*
  Real places, from real map data. Two providers behind one function:
    - OpenStreetMap via the Overpass API (default): free, no key, community-maintained, fair-use limits.
    - Google Places API (New), when GOOGLE_PLACES_API_KEY is set and PLACES_PROVIDER=google: paid per request,
      better hours coverage.
  Only named places come back, with exactly the fields the provider has. Nothing is filled in or guessed: no
  invented hours, prices or addresses. Results are cached per ~1 km grid square for a day.
*/

export type PlacesResult = { byKind: Partial<Record<PlaceKind, VerifiedPlace[]>>; provider: string };

const MILE = 1609.34;
const PER_KIND = 10;
const cache = new Map<string, { at: number; value: PlacesResult }>();
const failures = new Map<string, number>();
const DAY = 86_400_000;

export function distanceMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function safeUrl(u?: string): string | undefined {
  if (!u) return undefined;
  try {
    const url = new URL(u.startsWith("http") ? u : `https://${u}`);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString().slice(0, 400) : undefined;
  } catch {
    return undefined;
  }
}

// ── OpenStreetMap ────────────────────────────────────────────────────────────────────────────────

const OSM_FILTERS: Record<PlaceKind, string[]> = {
  playground: ['["leisure"="playground"]'],
  park: ['["leisure"="park"]'],
  library: ['["amenity"="library"]'],
  museum: ['["tourism"="museum"]'],
  nature: ['["leisure"="nature_reserve"]'],
  zoo: ['["tourism"="zoo"]', '["tourism"="aquarium"]'],
  garden: ['["leisure"="garden"]["garden:type"="botanical"]', '["tourism"="attraction"]["garden:type"="botanical"]'],
  picnic: ['["tourism"="picnic_site"]'],
  ice_cream: ['["amenity"="ice_cream"]', '["shop"="ice_cream"]'],
  bookstore: ['["shop"="books"]'],
  beach: ['["natural"="beach"]'],
};

type OsmEl = { type: "node" | "way" | "relation"; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

function classify(t: Record<string, string>): PlaceKind | null {
  if (t.leisure === "playground") return "playground";
  if (t.amenity === "library") return "library";
  if (t.tourism === "museum") return "museum";
  if (t.tourism === "zoo" || t.tourism === "aquarium") return "zoo";
  if (t["garden:type"] === "botanical") return "garden";
  if (t.leisure === "nature_reserve") return "nature";
  if (t.tourism === "picnic_site") return "picnic";
  if (t.amenity === "ice_cream" || t.shop === "ice_cream") return "ice_cream";
  if (t.shop === "books") return "bookstore";
  if (t.natural === "beach") return "beach";
  if (t.leisure === "park") return "park";
  return null;
}

function osmAddress(t: Record<string, string>): string | undefined {
  const street = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ");
  const parts = [street, t["addr:city"]].filter(Boolean);
  return parts.length ? parts.join(", ").slice(0, 240) : undefined;
}

async function overpass(lat: number, lon: number, radiusMiles: number, kinds: PlaceKind[]): Promise<PlacesResult> {
  // A bounding box is far cheaper for Overpass than "around"; distance is filtered exactly afterwards.
  const miles = Math.min(radiusMiles, 10);
  const dLat = miles / 69;
  const dLon = miles / (69 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  const bbox = [lat - dLat, lon - dLon, lat + dLat, lon + dLon].map((n) => n.toFixed(4)).join(",");
  const parts = kinds.flatMap((k) => OSM_FILTERS[k].map((f) => `nwr${f}["name"];`));
  const query = `[out:json][timeout:20][bbox:${bbox}];(${parts.join("")});out center tags 600;`;
  // The public Overpass servers are run by volunteers and get busy; try the configured one, then two mirrors.
  const endpoints = [...new Set([env.OVERPASS_URL, "https://overpass.kumi.systems/api/interpreter"])];
  let body: { elements: OsmEl[] } | null = null;
  const errors: string[] = [];
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "user-agent": "Sidequest/0.1 (family activity app; beta)", accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(9_000),
        cache: "no-store",
      });
      if (!res.ok) {
        errors.push(`${new URL(endpoint).host} ${res.status}`);
        continue;
      }
      body = (await res.json()) as { elements: OsmEl[] };
      break;
    } catch (e) {
      errors.push(`${new URL(endpoint).host} ${e instanceof Error ? e.name : "error"}`);
    }
  }
  if (!body) throw new Error(`overpass unavailable: ${errors.join("; ")}`);
  const byKind: PlacesResult["byKind"] = {};
  const seen = new Set<string>();
  for (const el of body.elements ?? []) {
    const t = el.tags ?? {};
    const kind = classify(t);
    const plat = el.lat ?? el.center?.lat;
    const plon = el.lon ?? el.center?.lon;
    if (!kind || !kinds.includes(kind) || plat === undefined || plon === undefined || !t.name) continue;
    if (t.access === "private" || t.access === "no") continue;
    const miles2 = distanceMiles(lat, lon, plat, plon);
    if (miles2 > Math.min(radiusMiles, 10)) continue;
    const dedupe = `${kind}:${t.name.toLowerCase()}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    const place = VerifiedPlaceSchema.safeParse({
      id: `osm-${el.type}-${el.id}`,
      name: t.name.slice(0, 160),
      kind,
      lat: plat,
      lon: plon,
      distanceMiles: Math.round(miles2 * 10) / 10,
      address: osmAddress(t),
      openingHours: t.opening_hours?.slice(0, 240),
      website: safeUrl(t.website ?? t["contact:website"]),
      fee: t.fee === "no" ? "free" : t.fee === "yes" ? "paid" : "unknown",
      source: "openstreetmap",
      sourceUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
    });
    if (place.success) (byKind[kind] ??= []).push(place.data);
  }
  for (const k of Object.keys(byKind) as PlaceKind[]) byKind[k] = byKind[k]!.sort((a, b) => a.distanceMiles - b.distanceMiles).slice(0, PER_KIND);
  return { byKind, provider: "openstreetmap" };
}

// ── Geoapify (OpenStreetMap data, free plan) ─────────────────────────────────────────────────────

const GEOAPIFY_CATEGORIES: Record<PlaceKind, string> = {
  playground: "leisure.playground",
  park: "leisure.park",
  library: "education.library",
  museum: "entertainment.museum",
  nature: "national_park,leisure.park.nature_reserve",
  zoo: "entertainment.zoo,entertainment.aquarium",
  garden: "leisure.park.garden",
  picnic: "leisure.picnic.picnic_site",
  ice_cream: "catering.ice_cream",
  bookstore: "commercial.books",
  beach: "beach",
};

type GeoFeature = {
  properties: {
    name?: string;
    lat: number;
    lon: number;
    address_line2?: string;
    categories?: string[];
    opening_hours?: string;
    website?: string;
    place_id?: string;
    datasource?: { raw?: Record<string, string | number> };
  };
};

async function geoapify(lat: number, lon: number, radiusMiles: number, kinds: PlaceKind[]): Promise<PlacesResult> {
  const byKind: PlacesResult["byKind"] = {};
  const meters = Math.round(Math.min(radiusMiles, 10) * MILE);
  await Promise.all(
    kinds.map(async (kind) => {
      const url = new URL("https://api.geoapify.com/v2/places");
      url.search = new URLSearchParams({
        categories: GEOAPIFY_CATEGORIES[kind],
        filter: `circle:${lon},${lat},${meters}`,
        bias: `proximity:${lon},${lat}`,
        limit: String(PER_KIND * 2),
        apiKey: env.GEOAPIFY_API_KEY!,
      }).toString();
      const res = await fetch(url, { signal: AbortSignal.timeout(8000), next: { revalidate: 86400 } });
      if (!res.ok) throw new Error(`geoapify ${res.status}`);
      const body = (await res.json()) as { features?: GeoFeature[] };
      const seen = new Set<string>();
      for (const f of body.features ?? []) {
        const p = f.properties;
        if (!p.name || seen.has(p.name.toLowerCase())) continue;
        seen.add(p.name.toLowerCase());
        const raw = p.datasource?.raw ?? {};
        const osm = raw.osm_type && raw.osm_id ? `https://www.openstreetmap.org/${{ n: "node", w: "way", r: "relation" }[String(raw.osm_type)] ?? "node"}/${raw.osm_id}` : undefined;
        const parsed = VerifiedPlaceSchema.safeParse({
          id: `geo-${p.place_id ?? `${p.lat},${p.lon}`}`.slice(0, 120),
          name: p.name.slice(0, 160),
          kind,
          lat: p.lat,
          lon: p.lon,
          distanceMiles: Math.round(distanceMiles(lat, lon, p.lat, p.lon) * 10) / 10,
          address: p.address_line2?.slice(0, 240),
          openingHours: (p.opening_hours ?? (raw.opening_hours as string | undefined))?.slice(0, 240),
          website: safeUrl(p.website ?? (raw.website as string | undefined)),
          fee: raw.fee === "no" ? "free" : raw.fee === "yes" ? "paid" : "unknown",
          source: "openstreetmap",
          sourceUrl: osm ?? `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=18/${p.lat}/${p.lon}`,
        });
        if (parsed.success && parsed.data.distanceMiles <= Math.min(radiusMiles, 10)) (byKind[kind] ??= []).push(parsed.data);
      }
      byKind[kind] = (byKind[kind] ?? []).sort((a, b) => a.distanceMiles - b.distanceMiles).slice(0, PER_KIND);
    }),
  );
  return { byKind, provider: "geoapify" };
}

// ── Google Places (optional) ─────────────────────────────────────────────────────────────────────

const GOOGLE_TYPES: Record<PlaceKind, string[]> = {
  playground: ["playground"],
  park: ["park"],
  library: ["library"],
  museum: ["museum"],
  nature: ["hiking_area", "national_park"],
  zoo: ["zoo", "aquarium"],
  garden: ["botanical_garden"],
  picnic: ["picnic_ground"],
  ice_cream: ["ice_cream_shop"],
  bookstore: ["book_store"],
  beach: ["beach"],
};

type GPlace = {
  id: string;
  displayName?: { text: string };
  location?: { latitude: number; longitude: number };
  formattedAddress?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  regularOpeningHours?: { weekdayDescriptions?: string[] };
};

async function google(lat: number, lon: number, radiusMiles: number, kinds: PlaceKind[]): Promise<PlacesResult> {
  const byKind: PlacesResult["byKind"] = {};
  await Promise.all(
    kinds.map(async (kind) => {
      const res = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "X-Goog-Api-Key": env.GOOGLE_PLACES_API_KEY!,
          "X-Goog-FieldMask": "places.id,places.displayName,places.location,places.formattedAddress,places.websiteUri,places.googleMapsUri,places.regularOpeningHours.weekdayDescriptions",
        },
        body: JSON.stringify({
          includedTypes: GOOGLE_TYPES[kind],
          maxResultCount: PER_KIND,
          rankPreference: "DISTANCE",
          locationRestriction: { circle: { center: { latitude: lat, longitude: lon }, radius: Math.min(radiusMiles * MILE, 50_000) } },
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return;
      const body = (await res.json()) as { places?: GPlace[] };
      for (const p of body.places ?? []) {
        if (!p.displayName?.text || !p.location) continue;
        const parsed = VerifiedPlaceSchema.safeParse({
          id: `g-${p.id}`,
          name: p.displayName.text.slice(0, 160),
          kind,
          lat: p.location.latitude,
          lon: p.location.longitude,
          distanceMiles: Math.round(distanceMiles(lat, lon, p.location.latitude, p.location.longitude) * 10) / 10,
          address: p.formattedAddress?.slice(0, 240),
          openingHours: p.regularOpeningHours?.weekdayDescriptions?.join("; ").slice(0, 240),
          website: safeUrl(p.websiteUri),
          fee: "unknown",
          source: "google",
          sourceUrl: p.googleMapsUri ?? `https://www.google.com/maps/place/?q=place_id:${p.id}`,
        });
        if (parsed.success) (byKind[kind] ??= []).push(parsed.data);
      }
    }),
  );
  return { byKind, provider: "google" };
}

export async function findPlaces(lat: number, lon: number, radiusMiles: number, kinds: PlaceKind[]): Promise<PlacesResult> {
  const wanted = kinds.filter((k) => (PLACE_KINDS as readonly string[]).includes(k));
  const key = `${env.PLACES_PROVIDER}:${lat.toFixed(2)},${lon.toFixed(2)}:${radiusMiles}:${[...wanted].sort().join(",")}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < DAY) return hit.value;
  // Don't hammer a provider that just failed for this spot: remember the failure for 30 minutes.
  const failedAt = failures.get(key);
  if (failedAt && Date.now() - failedAt < 30 * 60_000) throw new Error("places provider recently unavailable");
  // A Geoapify key (free plan: 3,000 lookups/day, OpenStreetMap data) is used whenever it's set, since the public
  // Overpass servers often refuse or time out from cloud hosts.
  const value = await (
    env.PLACES_PROVIDER === "google" && env.GOOGLE_PLACES_API_KEY
      ? google(lat, lon, radiusMiles, wanted)
      : env.GEOAPIFY_API_KEY && env.PLACES_PROVIDER !== "google"
        ? geoapify(lat, lon, radiusMiles, wanted)
        : overpass(lat, lon, radiusMiles, wanted)
  ).catch((e: unknown) => {
    failures.set(key, Date.now());
    if (failures.size > 500) failures.delete(failures.keys().next().value!);
    throw e;
  });
  // Picnic quests can use any named park when there's no mapped picnic site.
  if (wanted.includes("picnic") && !value.byKind.picnic?.length && value.byKind.park?.length) value.byKind.picnic = value.byKind.park.map((p) => ({ ...p, kind: "picnic" as const }));
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return value;
}
