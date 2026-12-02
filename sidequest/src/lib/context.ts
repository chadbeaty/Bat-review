"use client";

import { useEffect } from "react";
import { LIBRARY } from "./quests/library";
import type { PlaceKind } from "./quests/types";
import { getState, setPlaces, setWeather, useStore } from "./store/store";
import { WeatherSchema } from "./weather/types";

/*
  Weather Brain and nearby places, fetched quietly in the background when Home opens so the BORED button never
  waits on the network. Weather refreshes every 30 minutes; places once a day or when the family moves or changes
  their radius. Coordinates are already rounded to ~1 km before they leave the phone.
*/

const WEATHER_TTL = 30 * 60_000;
const PLACES_TTL = 24 * 60 * 60_000;
export const PLACE_KINDS_USED: PlaceKind[] = [...new Set(LIBRARY.filter((q) => q.kind === "place").map((q) => q.placeKind!))];

export const allowPremium = (plan?: string) => plan === "premium" || process.env.NEXT_PUBLIC_BETA_ALL_ACCESS !== "0";

let weatherInflight = false;
let placesInflight = false;

export async function refreshWeather(force = false) {
  const s = getState();
  const loc = s.household?.location;
  if (!loc || weatherInflight) return;
  if (!force && s.weather && Date.now() - new Date(s.weather.fetchedAt).getTime() < WEATHER_TTL) return;
  weatherInflight = true;
  try {
    const res = await fetch(`/api/weather?lat=${loc.lat}&lon=${loc.lon}`);
    if (res.ok) {
      const w = WeatherSchema.safeParse(await res.json());
      if (w.success) setWeather(w.data);
    }
  } catch {
    // Offline: quests still come, just without the weather angle.
  } finally {
    weatherInflight = false;
  }
}

export async function refreshPlaces(force = false) {
  const s = getState();
  const h = s.household;
  const loc = h?.location;
  if (!h || !loc || h.radiusMiles <= 0 || placesInflight) return;
  const c = s.places;
  if (!force && c && c.lat === loc.lat && c.lon === loc.lon && c.radius === h.radiusMiles && Date.now() - new Date(c.at).getTime() < PLACES_TTL) return;
  placesInflight = true;
  try {
    const res = await fetch(`/api/places?lat=${loc.lat}&lon=${loc.lon}&radius=${h.radiusMiles}&kinds=${PLACE_KINDS_USED.join(",")}`);
    if (res.ok) {
      const body = (await res.json()) as { byKind: Record<string, unknown[]>; available: boolean };
      if (body.available) setPlaces({ at: new Date().toISOString(), lat: loc.lat, lon: loc.lon, radius: h.radiusMiles, byKind: body.byKind as never });
    }
  } catch {
  } finally {
    placesInflight = false;
  }
}

/** Places cache for the engine: undefined means "lookup unavailable" (quests become ideas, never invented venues). */
export function placesForEngine() {
  const s = getState();
  const loc = s.household?.location;
  const c = s.places;
  if (!loc || !c || c.lat !== loc.lat || c.lon !== loc.lon) return undefined;
  return c.byKind as never;
}

export function useBackgroundContext() {
  const loc = useStore((s) => (s.household?.location ? `${s.household.location.lat},${s.household.location.lon},${s.household.radiusMiles}` : ""));
  useEffect(() => {
    if (!loc) return;
    void refreshWeather();
    void refreshPlaces();
    const t = setInterval(() => void refreshWeather(), WEATHER_TTL);
    return () => clearInterval(t);
  }, [loc]);
}
