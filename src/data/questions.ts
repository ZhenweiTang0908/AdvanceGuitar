import { PITCH_NOTES, type NoteName, type Timbre } from "../types/music";
import type { ExerciseDefinition, FretboardMixedMix } from "../types/curriculum";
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
  { string: 6, fret: 0 },
  { string: 6, fret: 3 },
  { string: 6, fret: 5 },
  { string: 6, fret: 8 },
  { string: 6, fret: 10 },
  { string: 6, fret: 12 },
];

type FretBand = "low" | "mid" | "high";

function fretBand(fret: number): FretBand {
  if (fret <= 4) return "low";
  if (fret <= 7) return "mid";
  return "high";
}

/**
 * Medium location drills keep the answer mostly in the low position. With
 * eight rounds this is four low, two middle and two high targets.
 */
const LOCATE_BAND_QUOTA: readonly FretBand[] = ["low", "low", "low", "low", "mid", "mid", "high", "high"];

function locateFretboardQuestions(exercise: ExerciseDefinition, language: Language): FretboardQuestion[] {
  const partition = exercise.assessment ? "reserved" : "daily";
  const bands = shuffleSeeded(
    Array.from({ length: exercise.rounds }, (_, index) => LOCATE_BAND_QUOTA[index % LOCATE_BAND_QUOTA.length]),
    `${exercise.id}:fretboard-bands:${partition}`,
  );
  const pools: Record<FretBand, readonly { string: number; fret: number }[]> = {
    low: shuffleSeeded(FRETBOARD_TARGETS.filter((target) => fretBand(target.fret) === "low"), `${exercise.id}:low-targets:${partition}`),
    mid: shuffleSeeded(FRETBOARD_TARGETS.filter((target) => fretBand(target.fret) === "mid"), `${exercise.id}:mid-targets:${partition}`),
    high: shuffleSeeded(FRETBOARD_TARGETS.filter((target) => fretBand(target.fret) === "high"), `${exercise.id}:high-targets:${partition}`),
  };
  const cursors: Record<FretBand, number> = { low: 0, mid: 0, high: 0 };

  return bands.map((band, index) => {
    const pool = pools[band];
    const target = pool[cursors[band] % Math.max(pool.length, 1)];
    cursors[band] += 1;
    if (!target) throw new Error(`No ${band}-fret targets available for exercise ${exercise.id}`);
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

type FretboardDrillKind = "outer-strings" | "twelfth-fret" | "octave-no-b" | "octave-b";

/**
 * Mixed review rounds always contain every rule. The standard mix leans on
 * octave shapes, the balanced mix gives each rule two questions, and the
 * octave-focus mix spends six of eight questions on the B/no-B shapes.
 */
const ALL_RULES_SEQUENCES: Record<FretboardMixedMix, readonly FretboardDrillKind[]> = {
  standard: [
    "outer-strings",
    "twelfth-fret",
    "octave-no-b",
    "octave-b",
    "octave-no-b",
    "octave-b",
    "outer-strings",
    "octave-b",
  ],
  balanced: [
    "outer-strings",
    "twelfth-fret",
    "octave-no-b",
    "octave-b",
    "outer-strings",
    "twelfth-fret",
    "octave-no-b",
    "octave-b",
  ],
  "octave-focus": [
    "octave-no-b",
    "octave-b",
    "octave-no-b",
    "outer-strings",
    "octave-b",
    "octave-no-b",
    "twelfth-fret",
    "octave-b",
  ],
};

function pairsForDrillKind(kind: FretboardDrillKind): FretboardPair[] {
  if (kind === "outer-strings") return outerStringPairs();
  if (kind === "twelfth-fret") return twelfthFretPairs();
  return octavePairs(kind);
}

function questionFromPair(exercise: ExerciseDefinition, pair: FretboardPair, index: number, language: Language): FretboardQuestion {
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
}

function mixedRuleFretboardQuestions(exercise: ExerciseDefinition, language: Language): FretboardQuestion[] {
  const partition = exercise.assessment ? "reserved" : "daily";
  const pools = new Map<FretboardDrillKind, readonly FretboardPair[]>(
    (["outer-strings", "twelfth-fret", "octave-no-b", "octave-b"] as const).map((kind) => [
      kind,
      shuffleSeeded(pairsForDrillKind(kind), `${exercise.id}:${kind}:${partition}`),
    ]),
  );
  const cursors = new Map<FretboardDrillKind, number>();
  const sequence = ALL_RULES_SEQUENCES[exercise.fretboard?.mix ?? "standard"];

  return Array.from({ length: exercise.rounds }, (_, index) => {
    const kind = sequence[index % sequence.length];
    const pool = pools.get(kind);
    if (!pool) throw new Error(`No ${kind} targets available for exercise ${exercise.id}`);
    const cursor = cursors.get(kind) ?? 0;
    const pair = pool[cursor % Math.max(pool.length, 1)];
    cursors.set(kind, cursor + 1);
    if (!pair) throw new Error(`No ${kind} targets available for exercise ${exercise.id}`);
    return questionFromPair(exercise, pair, index, language);
  });
}

function drillFretboardQuestions(exercise: ExerciseDefinition, language: Language): FretboardQuestion[] {
  const mode = exercise.fretboard?.mode;
  if (!mode) throw new Error(`Exercise ${exercise.id} is missing its fretboard spec`);
  if (mode === "all-rules") return mixedRuleFretboardQuestions(exercise, language);
  const pairs = mode === "outer-strings"
    ? outerStringPairs()
    : mode === "twelfth-fret"
      ? twelfthFretPairs()
      : octavePairs(mode);
  const ordered = shuffleSeeded(pairs, `${exercise.id}:fretboard-order:${exercise.assessment ? "reserved" : "daily"}`);

  return Array.from({ length: exercise.rounds }, (_, index) => {
    const pair = ordered[index % Math.max(ordered.length, 1)];
    if (!pair) throw new Error(`No fretboard targets available for exercise ${exercise.id}`);
    return questionFromPair(exercise, pair, index, language);
  });
}

export function buildFretboardQuestions(exercise: ExerciseDefinition, language: Language = "en"): FretboardQuestion[] {
  return exercise.fretboard ? drillFretboardQuestions(exercise, language) : locateFretboardQuestions(exercise, language);
}

const CHORD_ROOTS = ["F", "G", "A", "B", "C", "D", "E"] as const;
type ChordRoot = (typeof CHORD_ROOTS)[number];
type ChordRootBand = "low" | "mid" | "high";

const CHORD_ROOT_BANDS: Record<ChordRootBand, readonly ChordRoot[]> = {
  low: ["F", "G"],
  mid: ["A", "B"],
  high: ["C", "D", "E"],
};

/**
 * A 20-round cycle: 15 low-position roots (frets 0-4, 75%), 4 middle-position
 * roots (frets 5-7, 20%), and 1 high-position root (frets 8-12, 5%).
 */
const CHORD_ROOT_BAND_SCHEDULE: readonly ChordRootBand[] = [
  "low", "mid", "low", "low", "low",
  "low", "high", "low", "low", "low",
  "mid", "low", "low", "low", "mid",
  "low", "low", "mid", "low", "low",
];

function chordRootForRound(exercise: ExerciseDefinition, roundIndex: number): { root: ChordRoot; fret: number } {
  const base = Math.max(0, exercise.day - 1) * 4;
  const slot = base + roundIndex;
  const band = CHORD_ROOT_BAND_SCHEDULE[slot % CHORD_ROOT_BAND_SCHEDULE.length];
  const roots = CHORD_ROOT_BANDS[band];
  const root = roots[slot % roots.length];
  const position = SIXTH_STRING_ROOTS.find((item) => item.note === root);
  if (!position) throw new Error(`Missing sixth-string position for chord root ${root}`);
  return { root, fret: position.fret };
}

export function buildChordQuestions(exercise: ExerciseDefinition, language: Language = "en"): ChordQuestion[] {
  const random = seededRandom(`${exercise.id}:chords:${exercise.assessment ? "reserved" : "daily"}`);
  return Array.from({ length: exercise.rounds }, (_, index) => {
    const { root, fret } = chordRootForRound(exercise, index);
    const isMinor = random() > 0.5;
    const answer = `${root}${isMinor ? "m" : ""}`;
    const others = CHORD_ROOTS.filter((candidate) => candidate !== root).slice(0, 3).flatMap((candidate) => [`${candidate}`, `${candidate}m`]);
    return {
      id: `${exercise.id}-chord-${index + 1}`,
      prompt: language === "de"
        ? `Verwende den ${isMinor ? "Em" : "E"}-Akkordgriff mit dem Grundton am ${fret}. Bund der sechsten Saite. Welcher Akkord ist das?`
        : `Using the ${isMinor ? "Em" : "E"} shape with its root at fret ${fret} on the sixth string, what is the chord?`,
      answer,
      choices: shuffleSeeded([answer, ...others.slice(0, 3)], `${exercise.id}-chord-choices-${index}`),
    };
  });
}

export function allPitchNames(): readonly NoteName[] {
  return PITCH_NOTES.map((note) => note.name);
}
