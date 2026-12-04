/*
  Records what you say with the microphone (works in iPhone home-screen apps, where the phone's own speech
  recognition often doesn't), stops by itself when you pause, and hands back the audio to be written out on the
  server. The microphone is released as soon as recording ends.
*/
import { createVoiceDetector } from "./voicedetect";

export type RecordFailure = "blocked" | "unsupported";

const TYPES = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];

export function canRecord(): boolean {
  return typeof window !== "undefined" && typeof window.MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
}

function pickType(): string | undefined {
  const MR = window.MediaRecorder;
  return TYPES.find((t) => {
    try {
      return MR.isTypeSupported(t);
    } catch {
      return false;
    }
  });
}

export type RecordHandlers = {
  /** Recording finished: the audio (empty when nothing was captured). */
  onAudio: (audio: Blob) => void;
  onFail: (why: RecordFailure) => void;
};

/** Must be called straight from a tap (phones only allow the microphone and audio from a tap). Returns stop(). */
export function startRecording(h: RecordHandlers): { stop: () => void; cancel: () => void } {
  let stream: MediaStream | null = null;
  let rec: MediaRecorder | null = null;
  let ctx: AudioContext | null = null;
  let tick: ReturnType<typeof setTimeout> | undefined;
  let stopRequested = false;
  let cancelled = false;
  let over = false;
  const chunks: Blob[] = [];

  // Created now, inside the tap, or iPhone keeps it silent.
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) ctx = new AC();
  } catch {
    ctx = null;
  }

  function release() {
    clearInterval(tick);
    stream?.getTracks().forEach((t) => t.stop());
    void ctx?.close().catch(() => undefined);
  }

  function fail(why: RecordFailure) {
    if (over) return;
    over = true;
    release();
    if (!cancelled) h.onFail(why);
  }

  function stop() {
    if (stopRequested) return;
    stopRequested = true;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
        return;
      } catch {
        /* fall through */
      }
    }
    if (!rec) return; // still waiting for the microphone; finishes when it arrives
    finish();
  }

  function finish() {
    if (over) return;
    over = true;
    release();
    if (!cancelled) h.onAudio(new Blob(chunks, { type: rec?.mimeType || chunks[0]?.type || "audio/mp4" }));
  }

  navigator.mediaDevices
    .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    .then((s) => {
      stream = s;
      if (cancelled || over) return release();
      const type = pickType();
      try {
        rec = type ? new MediaRecorder(s, { mimeType: type }) : new MediaRecorder(s);
      } catch {
        return fail("unsupported");
      }
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = finish;
      rec.onerror = () => fail("unsupported");
      rec.start(250);
      if (stopRequested) return void rec.stop();

      // Stop by itself when you pause. Without audio analysis it records until tapped or the time limit.
      const detector = createVoiceDetector();
      const t0 = performance.now();
      if (ctx) {
        try {
          void ctx.resume();
          const src = ctx.createMediaStreamSource(s);
          const an = ctx.createAnalyser();
          an.fftSize = 1024;
          src.connect(an);
          const buf = new Float32Array(an.fftSize);
          tick = setInterval(() => {
            an.getFloatTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
            if (detector.push(Math.sqrt(sum / buf.length), performance.now() - t0) === "done") stop();
          }, 50);
          return;
        } catch {
          /* no analysis: fall back to the time limit */
        }
      }
      tick = setTimeout(stop, 30_000);
    })
    .catch((e: unknown) => {
      const name = (e as { name?: string })?.name;
      fail(name === "NotAllowedError" || name === "SecurityError" || name === "NotFoundError" ? "blocked" : "unsupported");
    });

  return {
    stop,
    cancel: () => {
      cancelled = true;
      stop();
      if (!over) {
        over = true;
        release();
      }
    },
  };
}

/** Sends the recording to be written out. Returns the words, "" when nothing was said, or null when it failed. */
export async function transcribe(audio: Blob, lang: string): Promise<string | null> {
  const ext = audio.type.includes("webm") ? "webm" : audio.type.includes("ogg") ? "ogg" : "mp4";
  const form = new FormData();
  form.append("audio", new File([audio], `speech.${ext}`, { type: audio.type || "audio/mp4" }));
  form.append("lang", lang);
  try {
    const res = await fetch("/api/transcribe", { method: "POST", body: form });
    if (!res.ok) return null;
    const body = (await res.json()) as { text?: string };
    return (body.text ?? "").trim();
  } catch {
    return null;
  }
}

let availability: Promise<boolean> | null = null;
/** Whether this site can write out recordings (it needs a speech-to-text key on the server). Asked once per visit. */
export function transcriptionAvailable(): Promise<boolean> {
  availability ??= fetch("/api/transcribe", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { available: false }))
    .then((b: { available?: boolean }) => Boolean(b.available))
    .catch(() => false);
  return availability;
}
