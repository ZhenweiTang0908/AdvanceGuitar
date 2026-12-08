import { describe, expect, it } from "vitest";
import { buildFretboardQuestions } from "./questions";
import { allExercises } from "./exercises";
import { midiForPosition, noteNameForMidi } from "../music/fretboard";

const exercise = allExercises.find((candidate) => candidate.id === "day-1-fretboard")!;

describe("buildFretboardQuestions", () => {
  it("builds tappable targets inside the first twelve frets", () => {
    const questions = buildFretboardQuestions(exercise, "en");

    expect(questions).toHaveLength(exercise.rounds);
    for (const question of questions) {
      expect(question.fret).toBeGreaterThanOrEqual(0);
      expect(question.fret).toBeLessThanOrEqual(12);
      expect([2, 6]).toContain(question.string);
      expect(question.targetMidi).toBe(midiForPosition(question.string, question.fret));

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
