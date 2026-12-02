import "server-only";
import type { NextRequest } from "next/server";

/*
  Best-effort rate limiting in memory, per server instance. Cheap and dependency-free; enough to stop a stuck
  client or a casual script during the beta. The real cost guardrail for AI is the per-account monthly allowance
  in the database (consume_ai_generation). Swap for a shared store (e.g. Upstash) only if abuse shows up.
*/
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return false;
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 5000) for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
  return true;
}

export function clientKey(req: NextRequest, scope: string): string {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  return `${scope}:${ip}`;
}

export function tooMany() {
  return Response.json({ error: "Too many requests. Try again in a minute." }, { status: 429, headers: { "retry-after": "60" } });
}
