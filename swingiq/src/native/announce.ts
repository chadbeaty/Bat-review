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
  frameRate: { warn: "This phone tops out at 120 frames, but speeds still work.", fail: "This phone can't film fast enough for speeds, sorry." },
  thermal: { warn: "Phone's running a little warm. Close out your other apps.", fail: "Phone's too hot. Give it a few minutes in the shade." },
  light: { warn: "It's a little dim. More light would help.", fail: "It's too dark. Get some more light on the box." },
  shutter: { warn: "The bat's going to blur a bit. More light would help.", fail: "Too dark for a fast shutter. I need more light." },
  level: { warn: "Straighten the phone out a little.", fail: "Phone's crooked. Straighten it out for me." },
  framing: { warn: "Step into the box so I can check the framing.", fail: "Back the phone up. I need you head to shoes." },
  ballRoom: { warn: "Slide over to one side so the ball has room.", fail: "Slide over to one side so the ball has room." },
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
  const text = w ? spoken(w) : "Looks good. Hit record whenever you're ready.";
  return text === lastSpoken ? null : text;
}

const has = (m?: MetricValue): m is MetricValue & { value: number } => !!m && m.source !== "unavailable" && m.value !== null;

/** "78 off the bat, 66 bat speed", or null when neither speed could be measured (never invent a number). */
function speeds(metrics: Partial<Record<MetricKey, MetricValue>>): string | null {
  const ev = metrics.exitVelocity;
  const bat = metrics.batSpeed;
  const parts: string[] = [];
  if (has(ev)) parts.push(`${Math.round(ev.value)} off the bat`);
  if (has(bat)) parts.push(`${Math.round(bat.value)} bat speed`);
  return parts.length ? parts.join(", ") : null;
}

/**
 * One swing's numbers, short enough to hear from the plate: "Swing 2, 78 off the bat, 66 bat speed."
 * Commas, not full stops, so it runs together like a person reading a radar gun instead of a list.
 */
export function swingSpeech(n: number, metrics: Partial<Record<MetricKey, MetricValue>>): string {
  const sp = speeds(metrics);
  return sp ? `Swing ${n}, ${sp}.` : `Swing ${n}, couldn't get a speed on that one.`;
}

/** Everything after a recording, read in one go: count, then each swing, then the best exit velo when there are several. */
export function sessionSpeech(swings: Partial<Record<MetricKey, MetricValue>>[]): string {
  if (!swings.length) return "Didn't catch a swing that time. Keep yourself head to shoes in the picture and run it back.";
  if (swings.length === 1) {
    const sp = speeds(swings[0]);
    return sp ? `Got one. ${cap(sp)}.` : "Got one, but couldn't get a speed on it.";
  }
  const lines = [`Got ${swings.length} swings.`];
  swings.forEach((m, i) => lines.push(swingSpeech(i + 1, m)));
  const evs = swings.map((m) => m.exitVelocity).filter(has).map((m) => m.value);
  if (evs.length >= 2) lines.push(`Best one was ${Math.round(Math.max(...evs))} off the bat.`);
  return lines.join(" ");
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
