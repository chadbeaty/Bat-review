import "server-only";
import { WeatherSchema, type Condition, type Weather } from "./types";

/*
  Weather Brain provider: Open-Meteo. Free, no API key, no account. Note their terms: the free API is for
  non-commercial use; once Sidequest charges money, switch on their paid API plan (or another provider behind
  this same function). Responses are cached for 30 minutes per ~1 km grid square.
*/

function condition(code: number): Condition {
  if (code === 0 || code === 1) return "clear";
  if (code === 2 || code === 3) return "clouds";
  if (code === 45 || code === 48) return "fog";
  if (code >= 95) return "storm";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  return "rain";
}

type OpenMeteo = {
  current: { temperature_2m: number; weather_code: number; is_day: number };
  hourly: { time: string[]; precipitation_probability: (number | null)[] };
  daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max: (number | null)[]; sunset: string[] };
  utc_offset_seconds: number;
};

export async function openMeteo(lat: number, lon: number): Promise<Weather> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: lat.toFixed(2),
    longitude: lon.toFixed(2),
    current: "temperature_2m,weather_code,is_day",
    hourly: "precipitation_probability",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunset",
    temperature_unit: "fahrenheit",
    timezone: "auto",
    forecast_days: "7",
  }).toString();
  const res = await fetch(url, { next: { revalidate: 1800 }, signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`weather ${res.status}`);
  const d = (await res.json()) as OpenMeteo;
  // Next 3 hours from the location's current local hour.
  const localNow = new Date(Date.now() + d.utc_offset_seconds * 1000).toISOString().slice(0, 13);
  const start = Math.max(0, d.hourly.time.findIndex((t) => t.startsWith(localNow)));
  const next3 = d.hourly.precipitation_probability.slice(start, start + 3).map((x) => x ?? 0);
  return WeatherSchema.parse({
    condition: condition(d.current.weather_code),
    tempF: d.current.temperature_2m,
    precipChance: next3.length ? Math.max(...next3) : 0,
    isDay: d.current.is_day === 1,
    sunset: d.daily.sunset[0]?.slice(11, 16),
    daily: d.daily.time.map((date, i) => ({
      date,
      condition: condition(d.daily.weather_code[i]),
      highF: d.daily.temperature_2m_max[i],
      lowF: d.daily.temperature_2m_min[i],
      precipChance: d.daily.precipitation_probability_max[i] ?? 0,
    })),
    source: "Open-Meteo",
    fetchedAt: new Date().toISOString(),
  });
}
