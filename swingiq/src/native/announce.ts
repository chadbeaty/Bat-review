// What Gapper says out loud while the phone films with the back camera (screen facing away from the hitter).
// Pure functions, so the wording is tested; speaking happens in speak.ts.
//
// Timing rule: nothing is said during a swing. The recording's own sound is how contact gets timed, so swing
// confirmations wait until well after the swing (see SWING_CONFIRM_DELAY_MS) and setup tips stop once recording starts.
import type { MetricKey, MetricValue } from "@/engine/types";
import type { SetupCheck } from "./capture";

/** Wait this long after a swing before confirming it, so the voice never lands in that swing's contact window. */
export const SWING_CONFIRM_DELAY_MS = 1500;

/** Short spoken versions of the setup checks' fixes (the on-screen text is longer). */
const SPOKEN_FIX: Partial<Record<SetupCheck["id"], { warn: string; fail: string }>> = {
  frameRate: { warn: "This phone films at 120. Speeds still work.", fail: "This phone can't film fast enough for speeds." },
  thermal: { warn: "Phone is running warm. Close other apps.", fail: "Phone is too hot. Shade it for a few minutes." },
  light: { warn: "A bit dim. More light helps.", fail: "Too dark. Turn on more lights." },
  shutter: { warn: "The bat will blur a little. More light helps.", fail: "Too dark for a fast shutter. More light." },
  level: { warn: "Straighten the phone.", fail: "Straighten the phone." },
  framing: { warn: "Step into the box so I can check the framing.", fail: "Move the phone back. Head to shoes has to fit." },
  ballRoom: { warn: "Slide the hitter to one side, so the ball has room.", fail: "Slide the hitter to one side, so the ball has room." },
};

/** Worst problem first: fails before warnings, then a fixed order (most important first). */
const ORDER: SetupCheck["id"][] = ["thermal", "frameRate", "framing", "light", "shutter", "level", "ballRoom"];

function spoken(c: SetupCheck): string {
  const s = SPOKEN_FIX[c.id];
  if (!s) return c.message;
  return c.status === "fail" ? s.fail : s.warn;
}

function worst(checks: SetupCheck[]): SetupCheck | null {
  const bad = checks.filter((c) => c.status !== "ok");
  if (!bad.length) return null;
  bad.sort((a, b) => (a.status === b.status ? ORDER.indexOf(a.id) - ORDER.indexOf(b.id) : a.status === "fail" ? -1 : 1));
  return bad[0];
}

/**
 * What to say when the live setup checks update, or null to stay quiet. Speaks only on a change: a new worst problem,
 * or everything turning green. Pass the text last spoken so a problem that hasn't changed isn't repeated.
 */
export function setupAnnouncement(checks: SetupCheck[], lastSpoken: string | null): string | null {
  if (!checks.length) return null;
  const w = worst(checks);
  const text = w ? spoken(w) : "All set. Tap record when you're ready.";
  return text === lastSpoken ? null : text;
}

const has = (m?: MetricValue): m is MetricValue & { value: number } => !!m && m.source !== "unavailable" && m.value !== null;

/** One swing's numbers, short enough to hear from the plate: "Swing 2. Exit velo 78. Bat speed 66." */
export function swingSpeech(n: number, metrics: Partial<Record<MetricKey, MetricValue>>): string {
  const ev = metrics.exitVelocity;
  const bat = metrics.batSpeed;
  const parts = [`Swing ${n}.`];
  if (has(ev)) parts.push(`Exit velo ${Math.round(ev.value)}.`);
  if (has(bat)) parts.push(`Bat speed ${Math.round(bat.value)}.`);
  if (!has(ev) && !has(bat)) parts.push("No speed on that one.");
  return parts.join(" ");
}

/** Everything after a recording, read in one go: count, then each swing, then the best exit velo when there are several. */
export function sessionSpeech(swings: Partial<Record<MetricKey, MetricValue>>[]): string {
  if (!swings.length) return "I didn't find a swing in that one. Keep head to shoes in the picture and try again.";
  const lines = [swings.length === 1 ? "One swing." : `${swings.length} swings.`];
  swings.forEach((m, i) => lines.push(swingSpeech(i + 1, m)));
  const evs = swings.map((m) => m.exitVelocity).filter(has).map((m) => m.value);
  if (evs.length >= 2) lines.push(`Best exit velo ${Math.round(Math.max(...evs))}.`);
  return lines.join(" ");
}
