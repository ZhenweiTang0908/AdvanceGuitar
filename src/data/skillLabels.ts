import type { MessageKey } from "../i18n";
import type { ExerciseDifficulty } from "../types/curriculum";
import type { SkillDomain } from "../types/music";

/** Skill names shown on exercise cards and the progress grid. */
export const SKILL_LABEL: Record<SkillDomain, MessageKey> = {
  ear: "skillEar",
  phrase: "skillPhrase",
  fretboard: "skillFretboard",
  chord: "skillChord",
  harmony: "skillHarmony",
};

/** Short names used by the library filter chips. */
export const SKILL_FILTER_LABEL: Record<SkillDomain, MessageKey> = {
  ear: "earLabel",
  phrase: "phraseLabel",
  fretboard: "fretboardLabel",
  chord: "chordLabel",
  harmony: "harmonyLabel",
};

export const DIFFICULTY_LABEL: Record<ExerciseDifficulty, MessageKey> = {
  easy: "difficultyEasy",
  medium: "difficultyMedium",
  hard: "difficultyHard",
};

/**
 * Harmony drills are not tied to a curriculum day, so their titles live here
 * instead of in the day's Markdown lesson. The fretboard drills are library
 * items as well, so they follow the same convention.
 */
export const EXERCISE_TITLE: Record<string, MessageKey> = {
  "harmony-quality-major-minor": "qualityBasicTitle",
  "harmony-quality-triads": "qualityTriadsTitle",
  "harmony-arpeggio-triads": "arpeggioTitle",
  "harmony-strum-major-minor": "strumBasicTitle",
  "harmony-strum-triads": "strumTriadsTitle",
  "fretboard-drill-outer-strings": "outerStringsTitle",
  "fretboard-drill-twelfth-fret": "twelfthFretTitle",
  "fretboard-drill-octave-no-b": "octaveNoBTitle",
  "fretboard-drill-octave-b": "octaveBTitle",
  "fretboard-drill-octave-mixed": "octaveMixedTitle",
  "fretboard-drill-all-rules": "allRulesTitle",
};

export const QUALITY_LABEL: Record<"major" | "minor" | "diminished" | "augmented", MessageKey> = {
  major: "qualityMajor",
  minor: "qualityMinor",
  diminished: "qualityDiminished",
  augmented: "qualityAugmented",
};
