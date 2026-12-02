import type { NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { QuestSchema } from "@/lib/quests/types";
import { serverSupabase } from "@/lib/supabase/server";
import { clientKey, rateLimit, tooMany } from "@/lib/server/ratelimit";

/** Stores a public, name-free copy of an AI or hunt quest so it can be shared as a link. */
export async function POST(req: NextRequest) {
  if (!rateLimit(clientKey(req, "share"), 10, 60_000)) return tooMany();
  const sb = await serverSupabase();
  if (!sb) return Response.json({ error: "Sharing links need the cloud database." }, { status: 503 });
  const { data } = await sb.auth.getUser();
  if (!data.user) return Response.json({ error: "Sign-in needed." }, { status: 401 });
  const body = z.object({ quest: QuestSchema }).safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Bad quest." }, { status: 400 });
  const q = body.data.quest;
  const words = q.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 28) || "quest";
  const slug = `${words}-${randomBytes(4).toString("hex")}`.slice(0, 40);
  const { error } = await sb.from("shared_quests").insert({ slug, quest_key: q.key, content: { ...q, quality: undefined }, created_by: data.user.id });
  if (error) return Response.json({ error: "Couldn't create a link." }, { status: 500 });
  return Response.json({ slug });
}
