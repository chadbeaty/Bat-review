import "server-only";
import { z } from "zod";

/*
  Server environment, validated once. Every integration is optional: without Supabase TwoFold runs as a demo on the
  device; without an AI key the Brain uses its on-device parser; without Resend invitations are shared as links.
*/
const optional = z.preprocess((v) => (v === "" ? undefined : v), z.string().optional());
const optionalUrl = z.preprocess((v) => (v === "" ? undefined : v), z.string().url().optional());
const num = (d: number) => z.preprocess((v) => (v === "" || v === undefined ? d : Number(v)), z.number().min(0));

const Schema = z.object({
  NEXT_PUBLIC_SITE_URL: optionalUrl,
  NEXT_PUBLIC_SUPABASE_URL: optionalUrl,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optional,

  AI_PROVIDER: z.preprocess((v) => (v === "" ? undefined : v), z.enum(["openai", "local"]).default("openai")),
  OPENAI_API_KEY: optional,
  OPENAI_MODEL: z.preprocess((v) => (v === "" ? undefined : v), z.string().default("gpt-5-mini")),
  // Used only to estimate cost in the usage log. Check current pricing and set these to match your model.
  OPENAI_INPUT_USD_PER_MTOK: num(0.25),
  OPENAI_OUTPUT_USD_PER_MTOK: num(2),
  AI_FREE_MONTHLY_CAPTURES: num(60),
  // Voice: writing out what you said. Groq is free (whisper-large-v3-turbo) and is used when its key is set;
  // otherwise OPENAI_API_KEY (gpt-4o-mini-transcribe, about $0.003 a minute). Without either, voice uses the
  // phone's own speech recognition, which iPhone home-screen apps often refuse.
  GROQ_API_KEY: optional,
  TRANSCRIBE_MODEL: optional,
  DEMO_AI: z.preprocess((v) => (v === "" || v === undefined ? "0" : v), z.enum(["0", "1"])),

  RESEND_API_KEY: optional,
  EMAIL_FROM: optional,

  // Notifications with the app closed (Milestone 2). All optional.
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: optional,
  VAPID_PRIVATE_KEY: optional,
  VAPID_SUBJECT: optional,
  CRON_SECRET: optional,
  /** Server-only. Used by the notification job alone, to read due reminders across households. */
  SUPABASE_SERVICE_ROLE_KEY: optional,
});

export const env = Schema.parse(process.env);

export const features = {
  cloud: Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  ai: env.AI_PROVIDER === "openai" && Boolean(env.OPENAI_API_KEY),
  transcribe: Boolean(env.GROQ_API_KEY || env.OPENAI_API_KEY),
  email: Boolean(env.RESEND_API_KEY && env.EMAIL_FROM),
  push: Boolean(env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
  jobs: Boolean(env.CRON_SECRET && env.SUPABASE_SERVICE_ROLE_KEY && env.NEXT_PUBLIC_SUPABASE_URL),
};
