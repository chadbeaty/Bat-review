"use client";

import { useState } from "react";
import { Icon } from "./Icon";
import { roundCoord, type Location } from "@/lib/household";
import { track } from "@/lib/analytics";

type Hit = { label: string; lat: number; lon: number };

/** Location: one tap with GPS, or type a town or ZIP. Rounded to ~1 km before it's stored anywhere. */
export function LocationPicker({ value, onChange }: { value?: Location; onChange: (l: Location | undefined) => void }) {
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [err, setErr] = useState("");

  async function label(lat: number, lon: number): Promise<string> {
    try {
      const r = await fetch(`/api/geocode?lat=${lat}&lon=${lon}`);
      if (r.ok) return ((await r.json()) as { label?: string }).label || "Near you";
    } catch {}
    return "Near you";
  }

  function useGps() {
    setErr("");
    if (!("geolocation" in navigator)) return setErr("This browser can't share location. Type your town instead.");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = roundCoord(pos.coords.latitude);
        const lon = roundCoord(pos.coords.longitude);
        onChange({ lat, lon, label: await label(lat, lon) });
        track("location_set", { method: "gps" });
        setBusy(false);
      },
      () => {
        setBusy(false);
        setErr("No problem. Type your town or ZIP instead.");
        track("location_denied", {});
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 3600_000 },
    );
  }

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (q.trim().length < 2) return;
    setBusy(true);
    setErr("");
    try {
      const r = await fetch(`/api/geocode?q=${encodeURIComponent(q.trim())}`);
      const body = r.ok ? ((await r.json()) as { results: Hit[] }) : { results: [] };
      setHits(body.results);
      if (!body.results.length) setErr("Couldn't find that. Try a town name or ZIP code.");
    } catch {
      setErr("Couldn't search right now.");
    }
    setBusy(false);
  }

  if (value) {
    return (
      <div className="flex items-center justify-between rounded-[22px] border-[1.5px] border-pine bg-cream px-4 py-4">
        <span className="inline-flex items-center gap-2 font-semibold">
          <Icon name="pin" /> {value.label}
        </span>
        <button type="button" onClick={() => onChange(undefined)} className="text-[14px] font-bold underline decoration-dotted underline-offset-4">
          Change
        </button>
      </div>
    );
  }

  return (
    <div>
      <button type="button" onClick={useGps} disabled={busy} className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-lagoon text-[16px] font-bold text-cream disabled:opacity-60">
        <Icon name="pin" /> {busy ? "Finding you…" : "Use my location"}
      </button>
      <form onSubmit={search} className="mt-3 flex gap-2">
        <label htmlFor="loc-q" className="sr-only">
          Town or ZIP
        </label>
        <input id="loc-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Or type a town or ZIP" className="h-14 min-w-0 flex-1 rounded-[18px] border-[1.5px] border-pine/25 bg-cream px-4 text-[16px] outline-none focus:border-pine" />
        <button type="submit" aria-label="Search" className="chip grid h-14 w-14 place-items-center rounded-full">
          <Icon name="magnifier" />
        </button>
      </form>
      {err ? <p className="mt-2 text-[14px] text-persimmon-deep">{err}</p> : null}
      {hits?.length ? (
        <ul className="mt-3 space-y-2">
          {hits.map((h) => (
            <li key={`${h.lat},${h.lon},${h.label}`}>
              <button
                type="button"
                onClick={() => {
                  onChange({ lat: roundCoord(h.lat), lon: roundCoord(h.lon), label: h.label.slice(0, 80) });
                  track("location_set", { method: "search" });
                }}
                className="w-full rounded-[18px] border-[1.5px] border-pine/20 bg-cream px-4 py-3 text-left text-[15px]"
              >
                {h.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
