import { describe, expect, it } from "vitest";
import { createVoiceDetector, VOICE_TIMING } from "@/lib/voicedetect";

/** Feeds loudness readings every 50 ms; returns the time "done" came back (or null). */
function feed(levels: (t: number) => number, until = 60_000) {
  const d = createVoiceDetector();
  for (let t = 0; t <= until; t += 50) if (d.push(levels(t), t) === "done") return { at: t, spoke: d.spoke };
  return { at: null, spoke: d.spoke };
}

describe("voice detector", () => {
  it("finishes after a short pause once you've spoken", () => {
    const r = feed((t) => (t > 600 && t < 2600 ? 0.1 : 0.004));
    expect(r.spoke).toBe(true);
    expect(r.at).toBeGreaterThanOrEqual(2600 + VOICE_TIMING.pauseMs - 50);
    expect(r.at).toBeLessThan(2600 + VOICE_TIMING.pauseMs + 200);
  });

  it("doesn't stop during a short breath between words", () => {
    const r = feed((t) => (t > 600 && t < 6000 && !(t > 2000 && t < 2800) ? 0.1 : 0.004));
    expect(r.at).toBeGreaterThan(6000);
  });

  it("isn't fooled by a noisy room", () => {
    const r = feed((t) => (t > 1000 && t < 3000 ? 0.2 : 0.05));
    expect(r.spoke).toBe(true);
    expect(r.at).toBeGreaterThan(3000);
  });

  it("stops waiting if nobody talks, and at the time limit if someone never stops", () => {
    expect(feed(() => 0.003).at).toBe(VOICE_TIMING.waitMs);
    expect(feed((t) => (t > 500 ? 0.1 : 0.003)).at).toBe(VOICE_TIMING.maxMs);
  });
});
