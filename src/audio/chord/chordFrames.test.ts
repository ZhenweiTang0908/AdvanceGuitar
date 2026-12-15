import { describe, expect, it } from "vitest";
import { activeFrame, ChordFrameTracker } from "./chordFrames";

const silent = { active: false, rms: 0.001 };
/** A window that still contains the attack: not judgeable yet. */
const settling = { active: true, rms: 0.2, fresh: false };

describe("ChordFrameTracker", () => {
  it("names a strum as soon as a settled frame is confident", () => {
    const tracker = new ChordFrameTracker();

    expect(tracker.push(activeFrame("major"))?.quality).toBe("major");
  });

  it("ignores the window that still holds the attack", () => {
    const tracker = new ChordFrameTracker();

    expect(tracker.push(activeFrame("major", 0.2, 0, 0.3, false))).toBeNull();
    expect(tracker.push(settling)).toBeNull();
    expect(tracker.push(activeFrame("major"))?.quality).toBe("major");
  });

  it("answers one strum once", () => {
    const tracker = new ChordFrameTracker();
    expect(tracker.push(activeFrame("major"))).not.toBeNull();

    // The same ring keeps being recognised, but this strum is already answered.
    for (let index = 0; index < 6; index += 1) {
      expect(tracker.push(activeFrame("major", 0.1))).toBeNull();
    }
  });

  it("counts the next strum of the same chord", () => {
    const tracker = new ChordFrameTracker();
    expect(tracker.push(activeFrame("major"))).not.toBeNull();

    // A new attack makes the window stale, which starts a fresh judgement.
    tracker.push(settling);
    expect(tracker.push(activeFrame("major"))?.quality).toBe("major");
  });

  it("counts every strum of a fast run", () => {
    const tracker = new ChordFrameTracker();
    let hits = 0;
    for (let strum = 0; strum < 10; strum += 1) {
      tracker.push(settling);
      if (tracker.push(activeFrame("major"))) hits += 1;
    }

    expect(hits).toBe(10);
  });

  it("recovers from silence", () => {
    const tracker = new ChordFrameTracker();
    tracker.push(activeFrame("major"));
    tracker.push(silent);
    tracker.push(silent);

    expect(tracker.push(activeFrame("minor"))?.quality).toBe("minor");
  });

  it("can still demand agreement when configured to", () => {
    const tracker = new ChordFrameTracker(2);

    expect(tracker.push(activeFrame("major"))).toBeNull();
    expect(tracker.push(activeFrame("minor"))).toBeNull();
    // Two frames for major now outvote the single minor frame.
    expect(tracker.push(activeFrame("major"))?.quality).toBe("major");
  });

  it("forgets everything on reset", () => {
    const tracker = new ChordFrameTracker();
    tracker.push(activeFrame("major"));
    tracker.reset();

    expect(tracker.push(activeFrame("major"))?.quality).toBe("major");
  });
});
