"use client";

export type VoiceFrequency = "every" | "fixes" | "every3";

/** Joke voices (Bells, Zarvox…) and the old 1990s-style ones (Fred, Eloquence voices) sound like robots. Never auto-pick them. */
const ROBOTIC = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|kathy|ralph|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;

/**
 * How natural a voice sounds, higher is better. Phones ship a small, flat "compact" voice by default and keep the
 * good ones (Premium, Enhanced, Siri, neural/"Natural") as extras, so we look for those by name and id.
 */
export function voiceRank(v: Pick<SpeechSynthesisVoice, "name" | "voiceURI" | "lang" | "localService">): number {
  const id = `${v.name} ${v.voiceURI}`.toLowerCase();
  if (ROBOTIC.test(v.name) || /eloquence|speech\.synthesis\.voice/.test(id)) return -100;
  let s = 0;
  if (/premium/.test(id)) s += 60;
  else if (/enhanced|neural|natural/.test(id)) s += 50;
  else if (/siri/.test(id)) s += 45;
  else if (/google (us|uk) english/.test(id)) s += 35;
  else if (/\b(ava|zoe|evan|nathan|allison|susan|tom|samantha|karen|daniel|moira)\b/.test(id)) s += 20;
  if (/compact/.test(id)) s -= 10;
  if (/^en[-_]us/i.test(v.lang)) s += 8;
  else if (/^en[-_](gb|au|ca|ie)/i.test(v.lang)) s += 4;
  return s;
}

/**
 * Short spoken cues through earbuds or the phone speaker (Web Speech API, on device, free).
 * Speech runs on its own system queue, so it never blocks camera processing.
 */
export const voice = {
  supported(): boolean {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  },
  /** English voices, most natural first. */
  voices(): SpeechSynthesisVoice[] {
    if (!this.supported()) return [];
    return window.speechSynthesis
      .getVoices()
      .filter((v) => v.lang.toLowerCase().startsWith("en"))
      .sort((a, b) => voiceRank(b) - voiceRank(a) || a.name.localeCompare(b.name));
  },
  /** The voice the player picked, or else the most natural one on the phone. */
  pick(voiceURI?: string | null): SpeechSynthesisVoice | undefined {
    const all = this.voices();
    return (voiceURI ? all.find((x) => x.voiceURI === voiceURI) : undefined) ?? all.find((v) => voiceRank(v) > -100);
  },
  /** iOS only allows speech after a tap. Call this from the "Start" button. */
  unlock() {
    if (!this.supported()) return;
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    window.speechSynthesis.speak(u);
  },
  say(text: string, voiceURI?: string | null) {
    if (!this.supported()) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    // Normal talking speed. Sped-up speech is a big part of what makes a phone voice sound like a machine.
    u.rate = 1;
    const v = this.pick(voiceURI);
    if (v) {
      u.voice = v;
      u.lang = v.lang;
    }
    window.speechSynthesis.speak(u);
  },
};

/** Whether to speak after swing number n, given the player's setting and whether the cue is a fix. */
export function shouldSpeak(freq: VoiceFrequency, n: number, isFix: boolean): boolean {
  if (freq === "every") return true;
  if (freq === "fixes") return isFix;
  return n % 3 === 0;
}
