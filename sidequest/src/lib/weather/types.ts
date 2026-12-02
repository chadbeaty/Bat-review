import { z } from "zod";

export const CONDITIONS = ["clear", "clouds", "fog", "rain", "storm", "snow"] as const;
export type Condition = (typeof CONDITIONS)[number];

export const DaySchema = z.object({
  date: z.string(),
  condition: z.enum(CONDITIONS),
  highF: z.number(),
  lowF: z.number(),
  precipChance: z.number().min(0).max(100),
});
export type DayForecast = z.infer<typeof DaySchema>;

export const WeatherSchema = z.object({
  condition: z.enum(CONDITIONS),
  tempF: z.number(),
  /** Highest chance of rain/snow in the next 3 hours, 0-100. */
  precipChance: z.number().min(0).max(100),
  isDay: z.boolean(),
  sunset: z.string().optional(),
  daily: z.array(DaySchema).max(7),
  source: z.string(),
  fetchedAt: z.string(),
});
export type Weather = z.infer<typeof WeatherSchema>;

export type WeatherFlags = { rain: boolean; snow: boolean; hot: boolean; cold: boolean; storm: boolean; outdoorOK: boolean };

export function weatherFlags(w?: Weather): WeatherFlags | undefined {
  if (!w) return undefined;
  const rain = w.condition === "rain" || w.condition === "storm" || w.precipChance >= 60;
  const storm = w.condition === "storm";
  const snow = w.condition === "snow";
  const hot = w.tempF >= 85;
  const cold = w.tempF <= 45;
  const outdoorOK = !rain && !storm && w.tempF > 25 && w.tempF < 97;
  return { rain, snow, hot, cold, storm, outdoorOK };
}

export function describeWeather(w: Weather): string {
  const t = `${Math.round(w.tempF)}°`;
  switch (w.condition) {
    case "clear":
      return w.isDay ? `Clear and ${t}` : `Clear night, ${t}`;
    case "clouds":
      return `Cloudy, ${t}`;
    case "fog":
      return `Foggy, ${t}`;
    case "rain":
      return `Rainy, ${t}`;
    case "storm":
      return `Stormy, ${t}`;
    case "snow":
      return `Snowing, ${t}`;
  }
}
