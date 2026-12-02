"use client";

import { supabase, ensureUser } from "./supabase/client";

/*
  Product analytics, stored in our own database (no paid analytics service). Events are batched and sent every few
  seconds or when the app goes to the background. Props never carry names or locations.
  What we measure for the beta: onboarding completion, repeat usage, BORED presses, quest generations, starts,
  completions, saves, shares, ratings, upgrade views and checkouts. See docs/BETA.md.
*/

type Ev = { name: string; props: Record<string, string | number | boolean | undefined>; at: string };
const QUEUE_KEY = "sidequest:analytics";
let queue: Ev[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let loaded = false;

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    queue = JSON.parse(window.localStorage.getItem(QUEUE_KEY) ?? "[]");
  } catch {
    queue = [];
  }
  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flush();
  });
}

function save() {
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(queue.slice(-300)));
  } catch {}
}

export function track(name: string, props: Ev["props"] = {}) {
  if (typeof window === "undefined") return;
  load();
  const clean: Ev["props"] = {};
  for (const [k, v] of Object.entries(props)) if (v !== undefined && typeof v !== "object") clean[k] = typeof v === "string" ? v.slice(0, 120) : v;
  queue.push({ name: name.replace(/[^a-z_]/g, "_").slice(0, 40), props: clean, at: new Date().toISOString() });
  save();
  if (process.env.NODE_ENV === "development") console.debug("[track]", name, clean);
  if (!timer) timer = setTimeout(() => void flush(), 4000);
}

export async function flush() {
  timer = null;
  const sb = supabase();
  if (!sb || !queue.length) return;
  const uid = await ensureUser();
  if (!uid) return;
  const batch = queue.slice(0, 50);
  const deviceId = (() => {
    try {
      return JSON.parse(window.localStorage.getItem("sidequest:v1") ?? "{}").deviceId as string | undefined;
    } catch {
      return undefined;
    }
  })();
  const { error } = await sb.from("analytics_events").insert(batch.map((e) => ({ name: e.name, props: e.props, occurred_at: e.at, device_id: deviceId })));
  if (!error) {
    queue = queue.slice(batch.length);
    save();
    if (queue.length) timer = setTimeout(() => void flush(), 1000);
  }
}
