import { describe, expect, it } from "vitest";
import type { MetricValue } from "@/engine/types";
import { SWING_CONFIRM_DELAY_MS, sessionSpeech, setupAnnouncement, swingSpeech } from "@/native/announce";
import type { SetupCheck } from "@/native/capture";

const ok = (id: SetupCheck["id"]): SetupCheck => ({ id, status: "ok", message: "fine" });
const mv = (key: MetricValue["key"], value: number | null): MetricValue =>
  value === null ? { key, source: "unavailable", value: null, confidence: 0, reason: "no" } : { key, source: "cv_estimated", value, confidence: 0.7 };

describe("spoken setup tips", () => {
  it("says the worst problem first: a fail before a warning", () => {
    const checks: SetupCheck[] = [ok("frameRate"), { id: "level", status: "warn", message: "" }, { id: "light", status: "fail", message: "" }];
    expect(setupAnnouncement(checks, null)).toBe("Too dark. Turn on more lights.");
  });

  it("doesn't repeat itself while nothing changes, and says when everything is green", () => {
    const bad: SetupCheck[] = [{ id: "framing", status: "fail", message: "" }];
    const first = setupAnnouncement(bad, null)!;
    expect(setupAnnouncement(bad, first)).toBeNull();
    expect(setupAnnouncement([ok("framing"), ok("light")], first)).toMatch(/All set/);
  });

  it("stays quiet before the first checks arrive", () => {
    expect(setupAnnouncement([], null)).toBeNull();
  });
});

describe("spoken results", () => {
  it("reads exit velo and bat speed, rounded", () => {
    expect(swingSpeech(2, { exitVelocity: mv("exitVelocity", 78.4), batSpeed: mv("batSpeed", 65.6) })).toBe("Swing 2. Exit velo 78. Bat speed 66.");
  });

  it("never invents a number: unavailable speeds are said as missing", () => {
    expect(swingSpeech(1, { exitVelocity: mv("exitVelocity", null), batSpeed: mv("batSpeed", null) })).toBe("Swing 1. No speed on that one.");
    expect(swingSpeech(3, { batSpeed: mv("batSpeed", 61) })).toBe("Swing 3. Bat speed 61.");
  });

  it("sums up a recording with the best exit velo", () => {
    const s = sessionSpeech([{ exitVelocity: mv("exitVelocity", 70) }, { exitVelocity: mv("exitVelocity", 81.2) }]);
    expect(s).toBe("2 swings. Swing 1. Exit velo 70. Swing 2. Exit velo 81. Best exit velo 81.");
    expect(sessionSpeech([])).toMatch(/didn't find a swing/);
  });

  it("waits until well after a swing to talk, so the voice can't be mistaken for contact", () => {
    expect(SWING_CONFIRM_DELAY_MS).toBeGreaterThanOrEqual(1000);
  });
});
