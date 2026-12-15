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
  /** Set only for skill "harmony"; the other skills are driven by the note pool. */
  harmony?: HarmonySpec;
}
