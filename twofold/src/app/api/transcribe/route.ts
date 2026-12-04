import type { NextRequest } from "next/server";
import OpenAI from "openai";
import { env, features } from "@/lib/env";
import { clientKey, rateLimit, tooMany } from "@/lib/server/ratelimit";
import { serverSupabase } from "@/lib/supabase/server";

/*
  Voice: turns a short recording from the Ask box into words. The words go back to the phone and are handled like
  anything typed; the recording isn't kept. Groq (free) when its key is set, otherwise OpenAI.
  Who can use it: signed-in members, and demo visitors only when DEMO_AI=1 (keeps the public demo free).
*/

export const runtime = "nodejs";
const MAX_BYTES = 4_000_000; // Vercel accepts request bodies up to ~4.5 MB; 45 s of speech is far below this.

async function allowed(req: NextRequest): Promise<{ ok: boolean; who: string }> {
  if (!features.transcribe) return { ok: false, who: "" };
  const sb = await serverSupabase();
  if (sb) {
    const { data } = await sb.auth.getUser();
    if (data.user) return { ok: true, who: `user:${data.user.id}` };
  }
  if (env.DEMO_AI === "1") return { ok: true, who: clientKey(req, "demo") };
  return { ok: false, who: "" };
}

function client() {
  if (env.GROQ_API_KEY)
    return { ai: new OpenAI({ apiKey: env.GROQ_API_KEY, baseURL: "https://api.groq.com/openai/v1", timeout: 20_000, maxRetries: 1 }), model: env.TRANSCRIBE_MODEL ?? "whisper-large-v3-turbo" };
  return { ai: new OpenAI({ apiKey: env.OPENAI_API_KEY, timeout: 20_000, maxRetries: 1 }), model: env.TRANSCRIBE_MODEL ?? "gpt-4o-mini-transcribe" };
}

export async function GET(req: NextRequest) {
  const { ok } = await allowed(req);
  return Response.json({ available: ok }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: NextRequest) {
  if (!rateLimit(clientKey(req, "transcribe"), 30, 60_000)) return tooMany();
  const { ok, who } = await allowed(req);
  if (!ok) return Response.json({ error: "Voice isn't set up here." }, { status: 403 });
  if (!rateLimit(`transcribe:${who}`, env.DEMO_AI === "1" && who.startsWith("demo") ? 10 : 30, 60_000)) return tooMany();

  let audio: File | null = null;
  let lang = "";
  try {
    const form = await req.formData();
    const f = form.get("audio");
    audio = f instanceof File ? f : null;
    lang = String(form.get("lang") ?? "");
  } catch {
    audio = null;
  }
  if (!audio || audio.size === 0) return Response.json({ text: "" });
  if (audio.size > MAX_BYTES) return Response.json({ error: "That was too long. Try a shorter message." }, { status: 413 });

  const language = /^[a-z]{2}/i.exec(lang)?.[0]?.toLowerCase();
  const { ai, model } = client();
  try {
    const out = await ai.audio.transcriptions.create({ file: audio, model, ...(language ? { language } : {}) });
    return Response.json({ text: (out.text ?? "").trim() });
  } catch (e) {
    console.error("transcribe failed", (e as { status?: number })?.status ?? "", (e as Error)?.message ?? e);
    return Response.json({ error: "Couldn't write that out. Try again, or type it." }, { status: 502 });
  }
}
