/*
  Talk instead of type, using the phone's own speech recognition (free, nothing leaves the browser but what the phone
  already sends to its speech service).

  Phones are fussy about this, iPhones most of all, so TwoFold doesn't leave the timing to the phone:
  - It listens continuously and decides itself when you've finished (a short pause after you last spoke).
  - If the phone gives up before you've said anything (iPhone often ends a session after a second or two of
    silence, or straight away), it quietly starts listening again until you've had a fair chance to speak.
  - iPhone can repeat everything said so far in each new result; repeats are folded together, not doubled up.
  - When the phone refuses the microphone, it says so plainly instead of "didn't catch that".
*/

export type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
};
export type RecognitionCtor = new () => Recognition;

export type DictationFailure = "blocked" | "nothing" | "offline";

export const DICTATION_MESSAGES: Record<DictationFailure, string> = {
  blocked: "Your phone isn't letting TwoFold use the microphone. Allow it in Settings, or tap the box and use the mic on your keyboard.",
  nothing: "I didn't hear anything. Tap the mic and talk, or type it.",
  offline: "Voice needs an internet connection. Type it for now.",
};

export const TIMING = {
  /** Quiet this long after you last spoke means you're done. */
  pauseMs: 1400,
  /** How long to wait for you to start talking before giving up. */
  waitForSpeechMs: 8000,
  /** Longest single message. */
  maxMs: 45_000,
  /** If the phone never confirms it stopped, deliver anyway after this. */
  stopGraceMs: 1500,
  /** Times to quietly restart a session the phone ended early. */
  maxRestarts: 6,
};

/** Joins the phone's results into one sentence, folding the repeats iPhone sends ("buy", "buy milk", "buy milk and eggs"). */
export function mergeTranscripts(parts: readonly string[]): string {
  let acc = "";
  for (const raw of parts) {
    const t = raw.replace(/\s+/g, " ").trim();
    if (!t) continue;
    if (!acc) {
      acc = t;
      continue;
    }
    const a = acc.toLowerCase();
    const b = t.toLowerCase();
    if (b.startsWith(a)) acc = t;
    else if (a.endsWith(b)) continue;
    else acc = `${acc} ${t}`;
  }
  return acc;
}

export type DictationHandlers = {
  /** Words so far, as you speak. */
  onText: (text: string) => void;
  /** You've finished: the whole message. */
  onDone: (text: string) => void;
  onFail: (why: DictationFailure) => void;
  /** Called once listening has fully ended, whatever the outcome. */
  onIdle: () => void;
};

/** Starts listening. Returns stop(): finish now and send what was heard. */
export function startDictation(R: RecognitionCtor, lang: string, h: DictationHandlers): { stop: () => void } {
  const startedAt = Date.now();
  let earlier = ""; // words from sessions the phone already ended
  let current = ""; // words from the session running now
  let rec: Recognition | null = null;
  let finishing = false;
  let over = false;
  let restarts = 0;
  let pauseTimer: ReturnType<typeof setTimeout> | undefined;
  let graceTimer: ReturnType<typeof setTimeout> | undefined;
  const capTimer = setTimeout(() => finish(), TIMING.maxMs);
  const waitTimer = setTimeout(() => {
    if (!heard()) finish();
  }, TIMING.waitForSpeechMs);

  const heard = () => mergeTranscripts([earlier, current]);

  function cleanup() {
    clearTimeout(pauseTimer);
    clearTimeout(graceTimer);
    clearTimeout(capTimer);
    clearTimeout(waitTimer);
    if (rec) {
      rec.onresult = null;
      rec.onend = null;
      rec.onerror = null;
    }
  }

  function end(outcome: { text: string } | { fail: DictationFailure }) {
    if (over) return;
    over = true;
    cleanup();
    try {
      rec?.abort?.();
    } catch {
      /* already stopped */
    }
    if ("text" in outcome) h.onDone(outcome.text);
    else h.onFail(outcome.fail);
    h.onIdle();
  }

  function deliver() {
    const text = heard();
    end(text ? { text } : { fail: "nothing" });
  }

  function finish() {
    if (over || finishing) return;
    finishing = true;
    clearTimeout(pauseTimer);
    try {
      rec?.stop();
    } catch {
      deliver();
      return;
    }
    // Some phones never fire "end" after stop(); don't leave the box stuck on "Listening…".
    graceTimer = setTimeout(deliver, TIMING.stopGraceMs);
  }

  function session() {
    const r = new R();
    rec = r;
    current = "";
    r.lang = lang;
    r.interimResults = true;
    r.continuous = true;
    r.onresult = (e) => {
      current = mergeTranscripts(Array.from(e.results, (res) => res[0]?.transcript ?? ""));
      const text = heard();
      if (!text) return;
      h.onText(text);
      clearTimeout(pauseTimer);
      if (!finishing) pauseTimer = setTimeout(finish, TIMING.pauseMs);
    };
    r.onerror = (e) => {
      const code = e?.error ?? "";
      if (code === "not-allowed" || code === "service-not-allowed" || code === "audio-capture") end({ fail: "blocked" });
      else if (code === "network") end(heard() ? { text: heard() } : { fail: "offline" });
      // "no-speech" and "aborted" are followed by "end", which decides what happens next.
    };
    r.onend = () => {
      earlier = heard();
      current = "";
      if (finishing || earlier) return deliver();
      // The phone stopped before you said anything: listen again while there's still time.
      const elapsed = Date.now() - startedAt;
      if (restarts < TIMING.maxRestarts && elapsed < TIMING.waitForSpeechMs) {
        restarts++;
        setTimeout(() => {
          if (over || finishing) return;
          try {
            session();
          } catch {
            end({ fail: "blocked" });
          }
        }, 120);
      } else deliver();
    };
    r.start();
  }

  try {
    session();
  } catch {
    end({ fail: "blocked" });
  }

  return { stop: finish };
}
