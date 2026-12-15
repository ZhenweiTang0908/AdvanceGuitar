export const FRET_COUNT = 12;

/** Open-string MIDI numbers, index 0 = 6th string (low E) through 5 = 1st string (high E). */
export const STANDARD_TUNING = [40, 45, 50, 55, 59, 64] as const;

export interface FretPosition {
  /** 1 = high E string, 6 = low E string. */
  string: number;
  /** 0 = open string, 1-12 = fret number. */
  fret: number;
  midi: number;
}

export function tuningForString(string: number): number {
  return STANDARD_TUNING[6 - string];
}

export function midiForPosition(string: number, fret: number): number {
  return tuningForString(string) + fret;
}

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

/**
 * German uses H for the natural B, which is the only spelling difference in the
 * sharp-based set used here.
 */
export function pitchClassName(pitchClass: number, language: "en" | "de" = "en"): string {
  const name = SHARP_NAMES[((pitchClass % 12) + 12) % 12];
  return language === "de" && name === "B" ? "H" : name;
}

/** Scientific pitch notation (C4 = MIDI 60). */
export function noteNameForMidi(midi: number, language: "en" | "de" = "en"): string {
  return `${pitchClassName(midi, language)}${Math.floor(midi / 12) - 1}`;
}
