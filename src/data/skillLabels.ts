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

export const QUALITY_LABEL: Record<"major" | "minor" | "diminished" | "augmented", MessageKey> = {
  major: "qualityMajor",
  minor: "qualityMinor",
  diminished: "qualityDiminished",
  augmented: "qualityAugmented",
};
