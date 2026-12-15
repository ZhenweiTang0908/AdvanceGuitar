import type { ChordQuality } from "../types/music";
import { pitchClassName } from "./fretboard";

export const CHORD_QUALITIES: readonly ChordQuality[] = ["major", "minor", "diminished", "augmented"];

/** Semitones above the root, closed position. Index 1 is the third that names the quality. */
export const CHORD_INTERVALS: Record<ChordQuality, readonly number[]> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  diminished: [0, 3, 6],
  augmented: [0, 4, 8],
};

const QUALITY_SUFFIX: Record<ChordQuality, string> = {
  major: "",
  minor: "m",
  diminished: "dim",
  augmented: "aug",
};

/**
 * Roots placed at C3 so every triad stays between C3 and G#4: low enough for a
 * guitar's voice, high enough that the partials of the fifth do not mask the third.
 */
export const CHORD_PLAYBACK_ROOT_MIDI = 48;

export function chordVoicing(rootPitchClass: number, quality: ChordQuality): number[] {
  const rootMidi = CHORD_PLAYBACK_ROOT_MIDI + (((rootPitchClass % 12) + 12) % 12);
  return CHORD_INTERVALS[quality].map((interval) => rootMidi + interval);
}

export function chordPitchClasses(rootPitchClass: number, quality: ChordQuality): number[] {
  return CHORD_INTERVALS[quality].map((interval) => (((rootPitchClass + interval) % 12) + 12) % 12);
}

export function chordSymbol(rootPitchClass: number, quality: ChordQuality, language: "en" | "de" = "en"): string {
  return `${pitchClassName(rootPitchClass, language)}${QUALITY_SUFFIX[quality]}`;
}

/** The interval above the root that separates major from minor. */
export function thirdInterval(quality: ChordQuality): number {
  return CHORD_INTERVALS[quality][1];
}

/** Pitch classes compared slot by slot, so any octave of the same tone counts. */
export function matchesPitchClassSequence(detected: readonly number[], target: readonly number[]): boolean {
  return detected.length === target.length && detected.every((pitchClass, index) => pitchClass === target[index]);
}
