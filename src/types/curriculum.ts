import type { ChordQuality, NoteName, SkillDomain, Timbre } from "./music";

/**
 * Extra configuration for skill "harmony". Quality drills ask for the triad
 * quality only; arpeggio drills ask the player to spell the chord tones.
 */
export interface HarmonySpec {
  mode: "quality" | "arpeggio" | "strum";
  /** Qualities offered as answers, in answer order. */
  qualities: readonly ChordQuality[];
}

export type ExerciseDifficulty = "easy" | "medium" | "hard";

/** Standalone fretboard drills not tied to a curriculum day. */
export type FretboardDrillMode = "outer-strings" | "twelfth-fret" | "octave-no-b" | "octave-b" | "octave-mixed" | "all-rules";

export type FretboardMixedMix = "standard" | "balanced" | "octave-focus";

export interface FretboardSpec {
  mode: FretboardDrillMode;
  /** Rule quota used when mode is "all-rules". */
  mix?: FretboardMixedMix;
}

export interface CurriculumDay {
  day: number;
  week: number;
  title: string;
  goal: string;
  minutes: number;
  newNotes: readonly NoteName[];
  exerciseIds: readonly string[];
  songTask: boolean;
  assessment: boolean;
  body: string;
}

export interface ExerciseDefinition {
  id: string;
  day: number;
  title: string;
  description: string;
  skill: SkillDomain;
  rounds: number;
  notePool: readonly NoteName[];
  phraseLength: number;
  timbres: readonly Timbre[];
  assessment: boolean;
  difficulty: ExerciseDifficulty;
  /** Set only for skill "harmony"; the other skills are driven by the note pool. */
  harmony?: HarmonySpec;
  /** Set for standalone fretboard drills; day exercises use plain note location. */
  fretboard?: FretboardSpec;
}
