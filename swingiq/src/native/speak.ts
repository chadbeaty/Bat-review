"use client";
// Speaks through the iPhone's speaker while Gapper's camera records. In the iOS app it uses the native voice
// (AVSpeechSynthesizer), which keeps playing out loud while the camera and microphone are running; anywhere else it
// falls back to the browser voice. Follows the player's voice settings (Profile › Voice); with none picked, both pick
// the most natural voice installed on the phone instead of the flat default one.
import { voice } from "@/live/voice";
import type { Settings } from "@/lib/store/types";
import { nativeCapture } from "./capture";

export function voiceAllowed(s: Pick<Settings, "voiceOn" | "quiet">): boolean {
  return s.voiceOn && !s.quiet;
}

export function speak(text: string, s: Pick<Settings, "voiceOn" | "quiet" | "voiceURI">): void {
  if (!text || !voiceAllowed(s)) return;
  const cap = nativeCapture();
  if (cap?.speak) {
    cap.speak({ text, voice: s.voiceURI ?? undefined }).catch(() => voice.say(text, s.voiceURI));
    return;
  }
  voice.say(text, s.voiceURI);
}
