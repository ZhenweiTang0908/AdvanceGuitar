import type { ChordQuality } from "../types/music";
import type { ExerciseDefinition } from "../types/curriculum";
import { chordPitchClasses, chordSymbol, chordVoicing } from "../music/chords";
import { pickSeeded, seededRandom, shuffleSeeded } from "./random";

export interface QualityQuestion {
  id: string;
  rootPitchClass: number;
  quality: ChordQuality;
  symbol: string;
  /** MIDI notes to play back for this chord. */
  voicing: readonly number[];
  choices: readonly ChordQuality[];
}

export interface ArpeggioQuestion {
  id: string;
  rootPitchClass: number;
  quality: ChordQuality;
  symbol: string;
  /** Chord tones in playing order; compared as pitch classes so any octave counts. */
  targetPitchClasses: readonly number[];
  voicing: readonly number[];
}

/** The seven natural roots, so every chord symbol stays readable and no sharps appear. */
const ROOTS = [0, 2, 4, 5, 7, 9, 11] as const;

function harmonySpec(exercise: ExerciseDefinition) {
  if (!exercise.harmony) throw new Error(`Exercise ${exercise.id} is missing its harmony spec`);
  return exercise.harmony;
}

/**
 * Spreads the qualities evenly across the round so a short drill never leaves
 * one quality unheard. The shuffled order also stops the sequence from
 * repeating the same quality at the same position every session.
 */
export function balancedQualities(qualities: readonly ChordQuality[], rounds: number, seed: string): ChordQuality[] {
  if (qualities.length === 0) throw new Error("A harmony drill needs at least one quality");
  const ordered = shuffleSeeded(qualities, seed);
  return Array.from({ length: rounds }, (_, index) => ordered[index % ordered.length]);
}

export function buildQualityQuestions(exercise: ExerciseDefinition, language: "en" | "de" = "en"): QualityQuestion[] {
  const spec = harmonySpec(exercise);
  const random = seededRandom(`${exercise.id}:quality`);
  const qualities = balancedQualities(spec.qualities, exercise.rounds, `${exercise.id}:quality-order`);

  return qualities.map((quality, index) => {
    const rootPitchClass = pickSeeded(ROOTS, random);
    return {
      id: `${exercise.id}-quality-${index + 1}`,
      rootPitchClass,
      quality,
      symbol: chordSymbol(rootPitchClass, quality, language),
      voicing: chordVoicing(rootPitchClass, quality),
      choices: spec.qualities,
    };
  });
}

export function buildArpeggioQuestions(exercise: ExerciseDefinition, language: "en" | "de" = "en"): ArpeggioQuestion[] {
  const spec = harmonySpec(exercise);
  const random = seededRandom(`${exercise.id}:arpeggio`);
  const qualities = balancedQualities(spec.qualities, exercise.rounds, `${exercise.id}:arpeggio-order`);

  return qualities.map((quality, index) => {
    const rootPitchClass = pickSeeded(ROOTS, random);
    return {
      id: `${exercise.id}-arpeggio-${index + 1}`,
      rootPitchClass,
      quality,
      symbol: chordSymbol(rootPitchClass, quality, language),
      targetPitchClasses: chordPitchClasses(rootPitchClass, quality),
      voicing: chordVoicing(rootPitchClass, quality),
    };
  });
}
