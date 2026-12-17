import { describe, expect, it } from "vitest";
import { buildChordQuestions, buildFretboardQuestions } from "./questions";
import { allExercises, dayExercises, getExercise } from "./exercises";
import { midiForPosition, noteNameForMidi } from "../music/fretboard";

const exercise = allExercises.find((candidate) => candidate.id === "day-1-fretboard")!;

function drill(id: string) {
  const found = getExercise(id);
  if (!found) throw new Error(`Missing drill ${id}`);
  return found;
}

describe("buildFretboardQuestions", () => {
  it("builds tappable targets inside the first twelve frets", () => {
    const questions = buildFretboardQuestions(exercise, "en");

    expect(questions).toHaveLength(exercise.rounds);
    for (const question of questions) {
      expect(question.fret).toBeGreaterThanOrEqual(0);
      expect(question.fret).toBeLessThanOrEqual(12);
      expect([2, 6]).toContain(question.string);
      expect(question.targetMidi).toBe(midiForPosition(question.string, question.fret));
      expect(question.reference).toBeUndefined();

      const parsed = /^Find (.+) on string (\d)\.$/.exec(question.prompt);
      expect(parsed).not.toBeNull();
      expect(parsed?.[1]).toBe(noteNameForMidi(question.targetMidi, "en"));
      expect(Number(parsed?.[2])).toBe(question.string);
    }
  });

  it("is deterministic for the same exercise", () => {
    expect(buildFretboardQuestions(exercise, "en")).toEqual(buildFretboardQuestions(exercise, "en"));
  });

  it("localizes the prompt", () => {
    const [question] = buildFretboardQuestions(exercise, "de");
    expect(question.prompt).toMatch(/^Finde .+ auf Saite \d\.$/);
  });

  it("keeps the medium location drills weighted towards the low position", () => {
    const locateExercises = dayExercises.filter((candidate) => candidate.skill === "fretboard");
    let low = 0;
    let mid = 0;
    let high = 0;

    for (const candidate of locateExercises) {
      const questions = buildFretboardQuestions(candidate, "en");
      expect(questions).toHaveLength(candidate.rounds);
      const bands = questions.map((question) => question.fret <= 4 ? "low" : question.fret <= 7 ? "mid" : "high");
      expect(bands.filter((band) => band === "low")).toHaveLength(4);
      expect(bands.filter((band) => band === "mid")).toHaveLength(2);
      expect(bands.filter((band) => band === "high")).toHaveLength(2);
      low += bands.filter((band) => band === "low").length;
      mid += bands.filter((band) => band === "mid").length;
      high += bands.filter((band) => band === "high").length;
    }

    const total = low + mid + high;
    expect(total).toBe(224);
    expect(low / total).toBeCloseTo(0.5, 2);
    expect(mid / total).toBeCloseTo(0.25, 2);
    expect(high / total).toBeCloseTo(0.25, 2);
  });
});

describe("fretboard drills from the guide", () => {
  it("marks the first and sixth strings as carrying the same note names", () => {
    const found = drill("fretboard-drill-outer-strings");
    const questions = buildFretboardQuestions(found, "en");

    expect(questions).toHaveLength(found.rounds);
    for (const question of questions) {
      expect(question.reference).toBeDefined();
      const reference = question.reference!;
      expect([1, 6]).toContain(reference.string);
      expect(reference.string).not.toBe(question.string);
      expect(question.string).toBe(reference.string === 6 ? 1 : 6);
      expect(reference.fret).toBe(question.fret);
      expect(reference.fret).toBeGreaterThanOrEqual(1);
      expect(reference.fret).toBeLessThanOrEqual(11);
      expect(question.targetMidi).toBe(midiForPosition(question.string, question.fret));
      expect(question.prompt).toContain(`The marked key is`);
      expect(question.prompt).toContain(`on string ${question.string}.`);
    }
  });

  it("asks for the octave at fret 12 above an open string", () => {
    const found = drill("fretboard-drill-twelfth-fret");
    const questions = buildFretboardQuestions(found, "en");

    expect(questions).toHaveLength(6);
    for (const question of questions) {
      expect(question.reference).toEqual({
        string: question.string,
        fret: 0,
        midi: midiForPosition(question.string, 0),
      });
      expect(question.fret).toBe(12);
      expect(question.targetMidi - question.reference!.midi).toBe(12);
      expect(question.prompt).toContain("one octave higher");
    }
  });

  it("moves two frets when the octave shape avoids the B string", () => {
    const found = drill("fretboard-drill-octave-no-b");
    const questions = buildFretboardQuestions(found, "en");

    expect(questions).toHaveLength(found.rounds);
    for (const question of questions) {
      const reference = question.reference!;
      expect(Math.abs(question.string - reference.string)).toBe(2);
      expect(reference.string).not.toBe(2);
      expect(question.string).not.toBe(2);
      expect(question.fret - reference.fret).toBe(question.string < reference.string ? 2 : -2);
      expect(question.targetMidi - reference.midi).toBe(question.string < reference.string ? 12 : -12);
      expect(question.prompt).toContain(reference.string < question.string ? "one octave lower" : "one octave higher");
    }
  });

  it("moves three frets when the octave shape includes the B string", () => {
    const found = drill("fretboard-drill-octave-b");
    const questions = buildFretboardQuestions(found, "en");

    for (const question of questions) {
      const reference = question.reference!;
      expect(Math.abs(question.string - reference.string)).toBe(2);
      const path = [question.string, reference.string].sort((a, b) => a - b);
      expect(path[0]).toBeLessThanOrEqual(2);
      expect(path[1]).toBeGreaterThanOrEqual(2);
      expect(question.fret - reference.fret).toBe(question.string < reference.string ? 3 : -3);
      expect(question.targetMidi - reference.midi).toBe(question.string < reference.string ? 12 : -12);
    }
  });

  it("mixes both octave shapes and keeps every answer inside twelve frets", () => {
    const found = drill("fretboard-drill-octave-mixed");
    const questions = buildFretboardQuestions(found, "en");

    expect(questions).toHaveLength(found.rounds);
    for (const question of questions) {
      expect(question.reference).toBeDefined();
      expect(question.fret).toBeGreaterThanOrEqual(0);
      expect(question.fret).toBeLessThanOrEqual(12);
      expect(question.reference!.fret).toBeGreaterThanOrEqual(0);
      expect(question.reference!.fret).toBeLessThanOrEqual(12);
      expect(question.prompt).toMatch(/one octave (higher|lower)/);
    }
  });

  it("localizes the drill prompts", () => {
    const questions = buildFretboardQuestions(drill("fretboard-drill-octave-mixed"), "de");
    for (const question of questions) {
      expect(question.prompt).toMatch(/^Der markierte Ton ist .+ auf Saite \d, Bund \d+\. Finde denselben Ton eine Oktave (höher|tiefer) auf Saite \d\.$/);
    }
  });

  const MIXED_CASES = [
    { id: "fretboard-drill-all-rules", counts: { outer: 2, twelfth: 1, "octave-no-b": 2, "octave-b": 3 } },
    { id: "fretboard-drill-all-rules-balanced", counts: { outer: 2, twelfth: 2, "octave-no-b": 2, "octave-b": 2 } },
    { id: "fretboard-drill-all-rules-octave", counts: { outer: 1, twelfth: 1, "octave-no-b": 3, "octave-b": 3 } },
  ] as const;

  for (const mixedCase of MIXED_CASES) {
    it(`mixes all rules in ${mixedCase.id}`, () => {
      const found = drill(mixedCase.id);
      const questions = buildFretboardQuestions(found, "en");

      expect(questions).toHaveLength(8);
      const kinds = questions.map((question) => {
        const reference = question.reference;
        if (!reference) throw new Error("Mixed review question is missing its reference key");
        if (reference.string !== question.string && reference.fret === question.fret) return "outer";
        if (reference.string === question.string && reference.fret === 0 && question.fret === 12) return "twelfth";
        const shift = Math.abs(question.fret - reference.fret);
        if (Math.abs(question.string - reference.string) === 2 && shift === 2) return "octave-no-b";
        if (Math.abs(question.string - reference.string) === 2 && shift === 3) return "octave-b";
        return "unknown";
      });

      for (const [kind, count] of Object.entries(mixedCase.counts)) {
        expect(kinds.filter((value) => value === kind)).toHaveLength(count);
      }
      expect(kinds).not.toContain("unknown");
      for (const question of questions) {
        expect(question.fret).toBeGreaterThanOrEqual(0);
        expect(question.fret).toBeLessThanOrEqual(12);
        expect(question.reference!.fret).toBeGreaterThanOrEqual(0);
        expect(question.reference!.fret).toBeLessThanOrEqual(12);
        expect(question.targetMidi).toBe(midiForPosition(question.string, question.fret));
      }
    });
  }
});

describe("buildChordQuestions", () => {
  it("keeps 75 percent of chord roots in 0-4, 20 percent in 5-7 and 5 percent in 8-12", () => {
    const rootFrets: Record<string, number> = { F: 1, G: 3, A: 5, B: 7, C: 8, D: 10, E: 12 };
    const chordExercises = dayExercises.filter((candidate) => candidate.skill === "chord");
    const frets = chordExercises.flatMap((candidate) =>
      buildChordQuestions(candidate, "en").map((question) => {
        const root = question.answer.replace(/m$/, "");
        const parsed = /root at fret (\d+) on the sixth string/.exec(question.prompt);
        expect(parsed).not.toBeNull();
        const fret = Number(parsed![1]);
        expect(fret).toBe(rootFrets[root]);
        return fret;
      }),
    );

    expect(frets).toHaveLength(112);
    const low = frets.filter((fret) => fret <= 4).length;
    const mid = frets.filter((fret) => fret >= 5 && fret <= 7).length;
    const high = frets.filter((fret) => fret >= 8).length;

    expect(low).toBe(84);
    expect(mid).toBe(22);
    expect(high).toBe(6);
    expect(low / frets.length).toBeCloseTo(0.75, 2);
    expect(mid / frets.length).toBeCloseTo(0.2, 2);
    expect(high / frets.length).toBeCloseTo(0.05, 2);
  });
});
