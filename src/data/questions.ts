import { PITCH_NOTES, type NoteName, type Timbre } from "../types/music";
import type { ExerciseDefinition } from "../types/curriculum";
import { midiForPosition, noteNameForMidi, pitchClassName } from "../music/fretboard";
import { pickSeeded, seededRandom, shuffleSeeded } from "./random";
import { phrasesFor } from "./phraseBank";
import type { Language } from "../i18n";

export interface NoteQuestion {
  id: string;
  target: NoteName;
  timbre: Timbre;
  choices: readonly NoteName[];
}

export interface PhraseQuestion {
  id: string;
  target: readonly NoteName[];
  rhythm: readonly number[];
  timbre: Timbre;
}

export interface FretboardReference {
  string: number;
  fret: number;
  midi: number;
}

export interface FretboardQuestion {
  id: string;
  prompt: string;
  /** String the note must be found on. */
  string: number;
  /** Fret the answer sits on (within 0-12). */
  fret: number;
  targetMidi: number;
  /** Position of the key that is shown on the fretboard, when the drill provides one. */
  reference?: FretboardReference;
}

export interface ChordQuestion {
  id: string;
  prompt: string;
  answer: string;
  choices: readonly string[];
}

function pickTimbre(timbres: readonly Timbre[], random: () => number): Timbre {
  return pickSeeded(timbres, random);
}

export function buildNoteQuestions(exercise: ExerciseDefinition): NoteQuestion[] {
  const random = seededRandom(`${exercise.id}:notes:${exercise.assessment ? "reserved" : "daily"}`);
  return Array.from({ length: exercise.rounds }, (_, index) => {
    const target = pickSeeded(exercise.notePool, random);
    return {
      id: `${exercise.id}-note-${index + 1}`,
      target,
      timbre: pickTimbre(exercise.timbres, random),
      choices: shuffleSeeded(exercise.notePool, `${exercise.id}-choices-${index}`),
    };
  });
}

export function buildPhraseQuestions(exercise: ExerciseDefinition): PhraseQuestion[] {
  const random = seededRandom(`${exercise.id}:phrases`);
  const partition = exercise.assessment ? "reserved" : "daily";
  const candidates = phrasesFor(exercise.phraseLength, exercise.notePool, partition);
  const ordered = shuffleSeeded(candidates, `${exercise.id}:phrase-order`);
  return Array.from({ length: exercise.rounds }, (_, index) => {
    const entry = ordered[index % Math.max(ordered.length, 1)];
    if (!entry) throw new Error(`No ${exercise.phraseLength}-note phrases available for exercise ${exercise.id}`);
    return { id: `${exercise.id}-phrase-${index + 1}`, target: entry.notes, rhythm: entry.rhythm, timbre: pickTimbre(exercise.timbres, random) };
  });
}

const SIXTH_STRING_ROOTS = [
  { note: "F", fret: 1 },
  { note: "G", fret: 3 },
  { note: "A", fret: 5 },
  { note: "B", fret: 7 },
  { note: "C", fret: 8 },
  { note: "D", fret: 10 },
  { note: "E", fret: 12 },
] as const;

/** Every note the stage-1 curriculum uses, on the two strings it works on. */
const FRETBOARD_TARGETS: readonly { string: number; fret: number }[] = [
  ...PITCH_NOTES.map((note) => ({ string: 2, fret: note.secondStringFret })),
  { string: 6, fret: 3 },
  { string: 6, fret: 5 },
  { string: 6, fret: 8 },
  { string: 6, fret: 10 },
  { string: 6, fret: 12 },
];

function locateFretboardQuestions(exercise: ExerciseDefinition, language: Language): FretboardQuestion[] {
  return shuffleSeeded(FRETBOARD_TARGETS, `${exercise.id}:fretboard-order:${exercise.assessment ? "reserved" : "daily"}`)
    .slice(0, exercise.rounds)
    .map((target, index) => {
      const targetMidi = midiForPosition(target.string, target.fret);
      const label = noteNameForMidi(targetMidi, language);
      return {
        id: `${exercise.id}-fret-question-${index + 1}`,
        prompt: language === "de" ? `Finde ${label} auf Saite ${target.string}.` : `Find ${label} on string ${target.string}.`,
        string: target.string,
        fret: target.fret,
        targetMidi,
      };
    });
}

interface FretboardPair {
  reference: { string: number; fret: number };
  target: { string: number; fret: number };
  kind: "outer-strings" | "twelfth-fret" | "octave";
  direction?: "higher" | "lower";
}

/** Page 1, rule 1: the first and sixth strings carry the same note names at every fret. */
function outerStringPairs(): FretboardPair[] {
  const pairs: FretboardPair[] = [];
  for (const referenceString of [6, 1]) {
    const targetString = referenceString === 6 ? 1 : 6;
    // Frets 1-11 avoid the open/12th duplicate of the same pitch class on the target string.
    for (let fret = 1; fret <= 11; fret += 1) {
      pairs.push({
        reference: { string: referenceString, fret },
        target: { string: targetString, fret },
        kind: "outer-strings",
      });
    }
  }
  return pairs;
}

/** Page 1, rule 1: fret 12 is one octave above the open string. */
function twelfthFretPairs(): FretboardPair[] {
  return [6, 5, 4, 3, 2, 1].map((string) => ({
    reference: { string, fret: 0 },
    target: { string, fret: 12 },
    kind: "twelfth-fret" as const,
  }));
}

/**
 * Page 1, rule 2 and page 2: an octave shape crosses one string. It moves two
 * frets when the path avoids the B string and three frets when it includes it.
 */
function octavePairs(mode: "octave-no-b" | "octave-b" | "octave-mixed"): FretboardPair[] {
  const pairs: readonly (readonly [number, number])[] = mode === "octave-no-b"
    ? [[6, 4], [5, 3], [4, 6], [3, 5]]
    : mode === "octave-b"
      ? [[4, 2], [3, 1], [2, 4], [1, 3]]
      : [[6, 4], [5, 3], [4, 2], [3, 1], [4, 6], [3, 5], [2, 4], [1, 3]];

  const generated: FretboardPair[] = [];
  for (const [referenceString, targetString] of pairs) {
    const direction = targetString < referenceString ? "higher" : "lower";
    const pathIncludesB = Math.min(referenceString, targetString) <= 2 && Math.max(referenceString, targetString) >= 2;
    const shift = pathIncludesB ? 3 : 2;
    for (let fret = 0; fret <= 12; fret += 1) {
      const targetFret = direction === "higher" ? fret + shift : fret - shift;
      if (targetFret < 0 || targetFret > 12) continue;
      generated.push({
        reference: { string: referenceString, fret },
        target: { string: targetString, fret: targetFret },
        kind: "octave",
        direction,
      });
    }
  }
  return generated;
}

function fretboardDrillPrompt(pair: FretboardPair, language: Language): string {
  const note = pitchClassName(midiForPosition(pair.reference.string, pair.reference.fret), language);
  const referenceString = pair.reference.string;
  const referenceFret = pair.reference.fret;
  const targetString = pair.target.string;
  const direction = pair.direction === "higher" ? (language === "de" ? "höher" : "higher") : (language === "de" ? "tiefer" : "lower");

  if (language === "de") {
    const lead = `Der markierte Ton ist ${note} auf Saite ${referenceString}, Bund ${referenceFret}.`;
    if (pair.kind === "outer-strings") return `${lead} Finde denselben Tonnamen auf Saite ${targetString}.`;
    if (pair.kind === "twelfth-fret") return `${lead} Finde denselben Ton eine Oktave höher auf Saite ${targetString}.`;
    return `${lead} Finde denselben Ton eine Oktave ${direction} auf Saite ${targetString}.`;
  }

  const lead = `The marked key is ${note} on string ${referenceString}, fret ${referenceFret}.`;
  if (pair.kind === "outer-strings") return `${lead} Find the same note name on string ${targetString}.`;
  if (pair.kind === "twelfth-fret") return `${lead} Find the same note one octave higher on string ${targetString}.`;
  return `${lead} Find the same note one octave ${direction} on string ${targetString}.`;
}

function drillFretboardQuestions(exercise: ExerciseDefinition, language: Language): FretboardQuestion[] {
  const mode = exercise.fretboard?.mode;
  if (!mode) throw new Error(`Exercise ${exercise.id} is missing its fretboard spec`);
  const pairs = mode === "outer-strings"
    ? outerStringPairs()
    : mode === "twelfth-fret"
      ? twelfthFretPairs()
      : octavePairs(mode);
  const ordered = shuffleSeeded(pairs, `${exercise.id}:fretboard-order:${exercise.assessment ? "reserved" : "daily"}`);

  return Array.from({ length: exercise.rounds }, (_, index) => {
    const pair = ordered[index % Math.max(ordered.length, 1)];
    if (!pair) throw new Error(`No fretboard targets available for exercise ${exercise.id}`);
    const targetMidi = midiForPosition(pair.target.string, pair.target.fret);
    const referenceMidi = midiForPosition(pair.reference.string, pair.reference.fret);
    return {
      id: `${exercise.id}-fret-question-${index + 1}`,
      prompt: fretboardDrillPrompt(pair, language),
      string: pair.target.string,
      fret: pair.target.fret,
      targetMidi,
      reference: { string: pair.reference.string, fret: pair.reference.fret, midi: referenceMidi },
    };
  });
}

export function buildFretboardQuestions(exercise: ExerciseDefinition, language: Language = "en"): FretboardQuestion[] {
  return exercise.fretboard ? drillFretboardQuestions(exercise, language) : locateFretboardQuestions(exercise, language);
}

const CHORD_ROOTS = ["F", "G", "A", "B", "C", "D", "E"] as const;

export function buildChordQuestions(exercise: ExerciseDefinition, language: Language = "en"): ChordQuestion[] {
  const random = seededRandom(`${exercise.id}:chords:${exercise.assessment ? "reserved" : "daily"}`);
  return Array.from({ length: exercise.rounds }, (_, index) => {
    const root = pickSeeded(CHORD_ROOTS, random);
    const isMinor = random() > 0.5;
    const answer = `${root}${isMinor ? "m" : ""}`;
    const others = CHORD_ROOTS.filter((candidate) => candidate !== root).slice(0, 3).flatMap((candidate) => [`${candidate}`, `${candidate}m`]);
    return {
      id: `${exercise.id}-chord-${index + 1}`,
      prompt: language === "de"
        ? `Verwende den ${isMinor ? "Em" : "E"}-Akkordgriff mit dem Grundton am ${SIXTH_STRING_ROOTS.find((item) => item.note === root)?.fret ?? "?"}. Bund der sechsten Saite. Welcher Akkord ist das?`
        : `Using the ${isMinor ? "Em" : "E"} shape with its root at fret ${SIXTH_STRING_ROOTS.find((item) => item.note === root)?.fret ?? "?"} on the sixth string, what is the chord?`,
      answer,
      choices: shuffleSeeded([answer, ...others.slice(0, 3)], `${exercise.id}-chord-choices-${index}`),
    };
  });
}

export function allPitchNames(): readonly NoteName[] {
  return PITCH_NOTES.map((note) => note.name);
}
