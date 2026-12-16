import { describe, expect, it } from "vitest";
import { buildFretboardQuestions } from "./questions";
import { allExercises, getExercise } from "./exercises";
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
});
