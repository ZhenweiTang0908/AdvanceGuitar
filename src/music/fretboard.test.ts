import { describe, expect, it } from "vitest";
import { midiForPosition, noteNameForMidi, tuningForString } from "./fretboard";

describe("fretboard", () => {
  it("maps the open strings to standard tuning", () => {
    expect(tuningForString(6)).toBe(40);
    expect(tuningForString(5)).toBe(45);
    expect(tuningForString(4)).toBe(50);
    expect(tuningForString(3)).toBe(55);
    expect(tuningForString(2)).toBe(59);
    expect(tuningForString(1)).toBe(64);
  });

  it("counts frets as semitones", () => {
    expect(midiForPosition(2, 0)).toBe(59);
    expect(midiForPosition(2, 1)).toBe(60);
    expect(midiForPosition(2, 5)).toBe(64);
    expect(midiForPosition(2, 10)).toBe(69);
    expect(midiForPosition(1, 12)).toBe(76);
    expect(midiForPosition(6, 3)).toBe(43);
  });

  it("writes note names with octaves", () => {
    expect(noteNameForMidi(40)).toBe("E2");
    expect(noteNameForMidi(60)).toBe("C4");
    expect(noteNameForMidi(61)).toBe("C#4");
    expect(noteNameForMidi(64)).toBe("E4");
  });

  it("uses H for the natural B in German", () => {
    expect(noteNameForMidi(71, "en")).toBe("B4");
    expect(noteNameForMidi(71, "de")).toBe("H4");
    expect(noteNameForMidi(70, "de")).toBe("A#4");
  });
});
