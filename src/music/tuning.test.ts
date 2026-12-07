import { describe, expect, it } from "vitest";
import { STANDARD_STRINGS, centsBetween, foldCents, matchString, median } from "./tuning";

describe("tuning", () => {
  it("lists the standard open strings", () => {
    expect(STANDARD_STRINGS.map((item) => item.string)).toEqual([6, 5, 4, 3, 2, 1]);
    expect(STANDARD_STRINGS.map((item) => Number(item.frequency.toFixed(2)))).toEqual([82.41, 110, 146.83, 196, 246.94, 329.63]);
  });

  it("converts frequency ratios to cents", () => {
    expect(centsBetween(880, 440)).toBeCloseTo(1200, 6);
    expect(centsBetween(440, 440)).toBeCloseTo(0, 6);
    expect(centsBetween(452.89, 440)).toBeCloseTo(50, 1);
  });

  it("folds octaves into one octave of cents", () => {
    expect(foldCents(1200)).toBeCloseTo(0, 6);
    expect(foldCents(-1200)).toBeCloseTo(0, 6);
    expect(foldCents(1300)).toBeCloseTo(100, 6);
    expect(foldCents(-1300)).toBeCloseTo(-100, 6);
    expect(foldCents(600)).toBeCloseTo(600, 6);
    expect(foldCents(601)).toBeCloseTo(-599, 6);
  });

  it("matches an in-tune string", () => {
    expect(matchString(82.41)).toMatchObject({ string: 6, folded: false });
    expect(matchString(110)).toMatchObject({ string: 5, folded: false });
    expect(matchString(329.63)).toMatchObject({ string: 1, folded: false });
  });

  it("reports the distance in cents", () => {
    const match = matchString(452.89);
    expect(match?.string).toBe(5);
    expect(match?.cents).toBeCloseTo(50, 0);
  });

  it("folds the second harmonic back onto the low E string", () => {
    const match = matchString(164.81);
    expect(match?.string).toBe(6);
    expect(match?.folded).toBe(true);
    expect(Math.abs(match?.cents ?? 360)).toBeLessThan(1);
  });

  it("keeps the low E through a small detune of its harmonic", () => {
    expect(matchString(165.8)?.string).toBe(6);
    expect(matchString(163.8)?.string).toBe(6);
  });

  it("still prefers the high E when it is actually heard", () => {
    expect(matchString(329.63)?.string).toBe(1);
  });

  it("computes the median of a window", () => {
    expect(median([])).toBeNull();
    expect(median([110, 111, 109])).toBe(110);
    expect(median([110, 112, 111, 109])).toBe(110.5);
  });
});
