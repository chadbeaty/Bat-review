/*
  Hears when you've finished talking, from the microphone's loudness alone (no speech service involved).
  Fed a loudness reading every ~50 ms. It learns the room's background level in the first moments, counts you as
  talking once it's clearly louder than that, and says "done" after a short quiet pause, or at the time limit.
*/

export const VOICE_TIMING = {
  /** Quiet this long after you spoke means you're done. */
  pauseMs: 1500,
  /** If no talking is detected by now, stop and try the recording anyway (you may have spoken softly). */
  waitMs: 8000,
  /** Longest single message. */
  maxMs: 45_000,
  /** Time spent learning the room's background level. */
  calibrateMs: 400,
};

export type VoiceVerdict = "listening" | "done";

export function createVoiceDetector(timing = VOICE_TIMING) {
  let start: number | null = null;
  let floor = 0;
  let floorSamples = 0;
  let loudSince: number | null = null;
  let spoke = false;
  let quietSince: number | null = null;

  return {
    get spoke() {
      return spoke;
    },
    /** rms: loudness 0..1. t: milliseconds (any clock). */
    push(rms: number, t: number): VoiceVerdict {
      if (start === null) start = t;
      const elapsed = t - start;
      if (elapsed >= timing.maxMs) return "done";
      if (elapsed < timing.calibrateMs) {
        floor = (floor * floorSamples + rms) / (floorSamples + 1);
        floorSamples++;
        return "listening";
      }
      const threshold = Math.max(0.012, floor * 2.5);
      if (rms > threshold) {
        quietSince = null;
        loudSince ??= t;
        if (!spoke && t - loudSince >= 100) spoke = true;
      } else {
        loudSince = null;
        if (spoke) {
          quietSince ??= t;
          if (t - quietSince >= timing.pauseMs) return "done";
        } else {
          // Let the background level drift down if the room gets quieter.
          floor = floor * 0.98 + rms * 0.02;
        }
      }
      if (!spoke && elapsed >= timing.waitMs) return "done";
      return "listening";
    },
  };
}
