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
    expect(setupAnnouncement(checks, null)).toBe("It's too dark. Get some more light on the box.");
  });

  it("doesn't repeat itself while nothing changes, and says when everything is green", () => {
    const bad: SetupCheck[] = [{ id: "framing", status: "fail", message: "" }];
    const first = setupAnnouncement(bad, null)!;
    expect(setupAnnouncement(bad, first)).toBeNull();
    expect(setupAnnouncement([ok("framing"), ok("light")], first)).toMatch(/Looks good/);
  });

  it("stays quiet before the first checks arrive", () => {
    expect(setupAnnouncement([], null)).toBeNull();
  });
});

describe("spoken results", () => {
  it("reads exit velo and bat speed, rounded", () => {
    expect(swingSpeech(2, { exitVelocity: mv("exitVelocity", 78.4), batSpeed: mv("batSpeed", 65.6) })).toBe("Swing 2, 78 off the bat, 66 bat speed.");
  });

  it("never invents a number: unavailable speeds are said as missing", () => {
    expect(swingSpeech(1, { exitVelocity: mv("exitVelocity", null), batSpeed: mv("batSpeed", null) })).toBe("Swing 1, couldn't get a speed on that one.");
    expect(swingSpeech(3, { batSpeed: mv("batSpeed", 61) })).toBe("Swing 3, 61 bat speed.");
  });

  it("sums up a recording with the best exit velo", () => {
    const s = sessionSpeech([{ exitVelocity: mv("exitVelocity", 70) }, { exitVelocity: mv("exitVelocity", 81.2) }]);
    expect(s).toBe("Got 2 swings. Swing 1, 70 off the bat. Swing 2, 81 off the bat. Best one was 81 off the bat.");
    expect(sessionSpeech([])).toMatch(/Didn't catch a swing/);
    expect(sessionSpeech([{ exitVelocity: mv("exitVelocity", 78.4), batSpeed: mv("batSpeed", 65.6) }])).toBe("Got one. 78 off the bat, 66 bat speed.");
    expect(sessionSpeech([{ exitVelocity: mv("exitVelocity", null) }])).toMatch(/couldn't get a speed/);
  });

  it("reads like speech, not a list: no run of clipped one-word sentences", () => {
    const s = swingSpeech(2, { exitVelocity: mv("exitVelocity", 78), batSpeed: mv("batSpeed", 66) });
    expect(s.split(".").filter((x) => x.trim()).length).toBe(1);
  });

  it("waits until well after a swing to talk, so the voice can't be mistaken for contact", () => {
    expect(SWING_CONFIRM_DELAY_MS).toBeGreaterThanOrEqual(1000);
  });
});
