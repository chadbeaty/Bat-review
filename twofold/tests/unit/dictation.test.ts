import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TIMING, mergeTranscripts, startDictation, type Recognition } from "@/lib/dictation";

/** A stand-in for the phone's speech recognition that the test drives by hand. */
class FakeRec implements Recognition {
  static all: FakeRec[] = [];
  lang = "";
  interimResults = false;
  continuous = false;
  started = false;
  stopped = false;
  onresult: Recognition["onresult"] = null;
  onend: Recognition["onend"] = null;
  onerror: Recognition["onerror"] = null;
  constructor() {
    FakeRec.all.push(this);
  }
  start() {
    this.started = true;
  }
  stop() {
    this.stopped = true;
    queueMicrotask(() => this.onend?.());
  }
  abort() {}
  say(...parts: string[]) {
    this.onresult?.({ results: parts.map((t) => [{ transcript: t }]) });
  }
}
const last = () => FakeRec.all[FakeRec.all.length - 1];

function run() {
  const h = { onText: vi.fn(), onDone: vi.fn(), onFail: vi.fn(), onIdle: vi.fn() };
  const s = startDictation(FakeRec, "en-US", h);
  return { h, s };
}

beforeEach(() => {
  FakeRec.all = [];
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("mergeTranscripts", () => {
  it("folds iPhone's growing repeats into one sentence", () => {
    expect(mergeTranscripts(["Buy", "Buy milk", "buy milk and eggs"])).toBe("buy milk and eggs");
  });
  it("joins separate phrases and skips exact repeats", () => {
    expect(mergeTranscripts(["Buy milk", "and eggs", "and eggs"])).toBe("Buy milk and eggs");
    expect(mergeTranscripts(["", "  dentist  friday "])).toBe("dentist friday");
  });
});

describe("startDictation", () => {
  it("listens continuously and sends once you pause", async () => {
    const { h } = run();
    expect(last().continuous).toBe(true);
    last().say("Add chicken");
    last().say("Add chicken", " and beef to the list");
    expect(h.onText).toHaveBeenLastCalledWith("Add chicken and beef to the list");
    expect(h.onDone).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(TIMING.pauseMs + 10);
    expect(h.onDone).toHaveBeenCalledWith("Add chicken and beef to the list");
    expect(h.onIdle).toHaveBeenCalledTimes(1);
  });

  it("starts listening again when the phone quits before you've spoken (the iPhone bug)", async () => {
    const { h } = run();
    last().onend?.();
    await vi.advanceTimersByTimeAsync(200);
    expect(FakeRec.all).toHaveLength(2);
    expect(last().started).toBe(true);
    expect(h.onFail).not.toHaveBeenCalled();
    last().say("Dentist Friday at 3");
    last().onend?.(); // the phone ends on its own after hearing something: send it
    expect(h.onDone).toHaveBeenCalledWith("Dentist Friday at 3");
  });

  it("keeps what was said before the phone restarted", async () => {
    const { h } = run();
    last().say("Pick up dry cleaning");
    // Phone ends; this counts as heard, so it's sent.
    last().onend?.();
    expect(h.onDone).toHaveBeenCalledWith("Pick up dry cleaning");
  });

  it("gives up kindly if nothing is said", async () => {
    const { h } = run();
    for (let i = 0; i < 20; i++) {
      last().onerror?.({ error: "no-speech" });
      last().onend?.();
      await vi.advanceTimersByTimeAsync(500);
    }
    await vi.advanceTimersByTimeAsync(TIMING.waitForSpeechMs + TIMING.stopGraceMs);
    expect(h.onFail).toHaveBeenCalledWith("nothing");
    expect(h.onFail).toHaveBeenCalledTimes(1);
    expect(h.onIdle).toHaveBeenCalledTimes(1);
  });

  it("says plainly when the microphone is blocked", () => {
    const { h } = run();
    last().onerror?.({ error: "not-allowed" });
    last().onend?.();
    expect(h.onFail).toHaveBeenCalledWith("blocked");
    expect(h.onDone).not.toHaveBeenCalled();
  });

  it("tapping the mic again sends what you've said right away", async () => {
    const { h, s } = run();
    last().say("Call mom");
    s.stop();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.onDone).toHaveBeenCalledWith("Call mom");
    expect(h.onDone).toHaveBeenCalledTimes(1);
  });

  it("doesn't hang if the phone never confirms it stopped", async () => {
    const { h, s } = run();
    last().say("Soccer Saturday");
    last().stop = () => undefined;
    s.stop();
    await vi.advanceTimersByTimeAsync(TIMING.stopGraceMs + 10);
    expect(h.onDone).toHaveBeenCalledWith("Soccer Saturday");
  });
});
