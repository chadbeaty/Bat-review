import "server-only";
import { z } from "zod";

/*
  Server environment, validated once. Every integration is optional: Sidequest runs with none of them (quests from
  the built-in library, no weather, places shown as ideas, data on the device). Add keys to switch features on.
  A malformed value fails loudly at startup instead of half-working.
*/
const optionalUrl = z.preprocess((v) => (v === "" ? undefined : v), z.string().url().optional());
const optional = z.preprocess((v) => (v === "" ? undefined : v), z.string().optional());

const Schema = z.object({
  NEXT_PUBLIC_SITE_URL: optionalUrl,
  NEXT_PUBLIC_SUPABASE_URL: optionalUrl,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optional,
  SUPABASE_SERVICE_ROLE_KEY: optional,
  NEXT_PUBLIC_BETA_ALL_ACCESS: z.preprocess((v) => (v === "" || v === undefined ? "1" : v), z.enum(["0", "1"])),

  AI_PROVIDER: z.preprocess((v) => (v === "" ? undefined : v), z.enum(["anthropic", "none"]).default("anthropic")),
  ANTHROPIC_API_KEY: optional,
  AI_MODEL: z.preprocess((v) => (v === "" ? undefined : v), z.string().default("claude-opus-5-5")),

  WEATHER_PROVIDER: z.preprocess((v) => (v === "" ? undefined : v), z.enum(["open-meteo", "none"]).default("open-meteo")),
  PLACES_PROVIDER: z.preprocess((v) => (v === "" ? undefined : v), z.enum(["openstreetmap", "google", "none"]).default("openstreetmap")),
  GOOGLE_PLACES_API_KEY: optional,
  OVERPASS_URL: z.preprocess((v) => (v === "" ? undefined : v), z.string().url().default("https://overpass-api.de/api/interpreter")),
  GEOCODER_CONTACT: optional,

  STRIPE_SECRET_KEY: optional,
  STRIPE_WEBHOOK_SECRET: optional,
  STRIPE_PRICE_MONTHLY: optional,
  STRIPE_PRICE_YEARLY: optional,
});

export const env = Schema.parse(process.env);

export const features = {
  cloud: Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  ai: env.AI_PROVIDER === "anthropic" && Boolean(env.ANTHROPIC_API_KEY),
  weather: env.WEATHER_PROVIDER !== "none",
  places: env.PLACES_PROVIDER === "google" ? Boolean(env.GOOGLE_PLACES_API_KEY) : env.PLACES_PROVIDER === "openstreetmap",
  stripe: Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET && env.STRIPE_PRICE_MONTHLY && env.SUPABASE_SERVICE_ROLE_KEY),
  betaAllAccess: env.NEXT_PUBLIC_BETA_ALL_ACCESS === "1",
};
