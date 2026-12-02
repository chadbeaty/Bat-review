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
  DEMO_AI: z.preprocess((v) => (v === "" || v === undefined ? "0" : v), z.enum(["0", "1"])),

  RESEND_API_KEY: optional,
  EMAIL_FROM: optional,
});

export const env = Schema.parse(process.env);

export const features = {
  cloud: Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  ai: env.AI_PROVIDER === "openai" && Boolean(env.OPENAI_API_KEY),
  email: Boolean(env.RESEND_API_KEY && env.EMAIL_FROM),
};
