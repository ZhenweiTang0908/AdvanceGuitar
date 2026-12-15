import { describe, expect, it } from "vitest";
import {
  CHORD_INTERVALS,
  CHORD_QUALITIES,
  chordPitchClasses,
  chordSymbol,
  chordVoicing,
  matchesPitchClassSequence,
  thirdInterval,
} from "./chords";

describe("chord model", () => {
  it("spells the four triad qualities", () => {
    expect(CHORD_INTERVALS.major).toEqual([0, 4, 7]);
    expect(CHORD_INTERVALS.minor).toEqual([0, 3, 7]);
    expect(CHORD_INTERVALS.diminished).toEqual([0, 3, 6]);
    expect(CHORD_INTERVALS.augmented).toEqual([0, 4, 8]);
    expect(CHORD_QUALITIES).toEqual(["major", "minor", "diminished", "augmented"]);
  });

  it("makes the third the interval that names the quality", () => {
    expect(thirdInterval("major")).toBe(4);
    expect(thirdInterval("minor")).toBe(3);
    expect(thirdInterval("diminished")).toBe(3);
    expect(thirdInterval("augmented")).toBe(4);
  });

  it("wraps chord tones into a single octave", () => {
    expect(chordPitchClasses(0, "minor")).toEqual([0, 3, 7]);
    // B major: B, D#, F#
    expect(chordPitchClasses(11, "major")).toEqual([11, 3, 6]);
  });

  it("keeps every voicing inside the playback register", () => {
    for (const quality of CHORD_QUALITIES) {
      for (const root of [0, 11]) {
        const voicing = chordVoicing(root, quality);
        expect(voicing[0]).toBeGreaterThanOrEqual(48);
        expect(voicing[voicing.length - 1]).toBeLessThanOrEqual(67);
      }
    }
  });

  it("writes chord symbols, using H for the German B natural", () => {
    expect(chordSymbol(0, "major")).toBe("C");
    expect(chordSymbol(0, "minor")).toBe("Cm");
    expect(chordSymbol(2, "diminished")).toBe("Ddim");
    expect(chordSymbol(9, "minor")).toBe("Am");
    expect(chordSymbol(11, "augmented", "en")).toBe("Baug");
    expect(chordSymbol(11, "augmented", "de")).toBe("Haug");
  });

  it("compares chord tones slot by slot", () => {
    expect(matchesPitchClassSequence([0, 4, 7], [0, 4, 7])).toBe(true);
    expect(matchesPitchClassSequence([0, 3, 7], [0, 4, 7])).toBe(false);
    expect(matchesPitchClassSequence([4, 7, 0], [0, 4, 7])).toBe(false);
    expect(matchesPitchClassSequence([0, 4], [0, 4, 7])).toBe(false);
  });
});
