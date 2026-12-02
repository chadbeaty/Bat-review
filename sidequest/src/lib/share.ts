"use client";

import { baseKey } from "./history";
import type { Quest } from "./quests/types";
import { logEvent } from "./store/store";
import { ensureUser } from "./supabase/client";

/*
  Share Quest. Library quests have a permanent public page (/q/<slug>) with a share card image, so a parent can
  drop a link in the group chat and non-users land on something good. AI and hunt quests are stored once as a
  public, name-free copy (needs cloud). Without cloud, we share the quest as text.
*/

export function librarySlug(key: string): string | null {
  const k = baseKey(key);
  return k.startsWith("lib:") ? k.slice(4) : null;
}

async function publicUrl(q: Quest): Promise<string | null> {
  const lib = librarySlug(q.key);
  if (lib) return `${location.origin}/q/${lib}`;
  await ensureUser();
  try {
    const res = await fetch("/api/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ quest: q }) });
    if (!res.ok) return null;
    const { slug } = (await res.json()) as { slug: string };
    return `${location.origin}/q/${slug}`;
  } catch {
    return null;
  }
}

export function questAsText(q: Quest): string {
  const steps = q.steps.map((s, i) => `${i + 1}. ${s.text}`).join("\n");
  return `${q.title}\n${q.tagline}\n\n${q.supplies.length ? `You need: ${q.supplies.join(", ")}\n\n` : ""}${steps}\n\nFrom Sidequest`;
}

export async function shareQuest(q: Quest): Promise<"shared" | "copied" | "cancelled"> {
  const url = await publicUrl(q);
  const text = `${q.title}: ${q.tagline}`;
  logEvent(q, "shared", { hasUrl: Boolean(url) });
  try {
    if (navigator.share) {
      await navigator.share(url ? { title: q.title, text, url } : { title: q.title, text: questAsText(q) });
      return "shared";
    }
  } catch {
    return "cancelled";
  }
  try {
    await navigator.clipboard.writeText(url ? `${text} ${url}` : questAsText(q));
  } catch {}
  return "copied";
}
