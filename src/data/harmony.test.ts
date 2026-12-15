import { describe, expect, it } from "vitest";
import { allExercises } from "./exercises";
import { buildArpeggioQuestions, buildQualityQuestions } from "./harmony";
import { chordPitchClasses } from "../music/chords";

function exercise(id: string) {
  const found = allExercises.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`Missing exercise ${id}`);
  return found;
}

const basic = exercise("harmony-quality-major-minor");
const triads = exercise("harmony-quality-triads");
const arpeggio = exercise("harmony-arpeggio-triads");

describe("harmony question pools", () => {
  it("offers only the qualities the drill declares", () => {
    const questions = buildQualityQuestions(basic);

    expect(questions).toHaveLength(basic.rounds);
    for (const question of questions) {
      expect(["major", "minor"]).toContain(question.quality);
      expect(question.choices).toEqual(["major", "minor"]);
    }
  });

  it("spreads every quality evenly across a run", () => {
    const counts = new Map<string, number>();
    for (const question of buildQualityQuestions(triads)) {
      counts.set(question.quality, (counts.get(question.quality) ?? 0) + 1);
    }

    expect([...counts.keys()].sort()).toEqual(["augmented", "diminished", "major", "minor"]);
    for (const count of counts.values()) expect(count).toBe(2);
  });

  it("keeps the answer among the choices", () => {
    for (const question of buildQualityQuestions(triads)) {
      expect(question.choices).toContain(question.quality);
    }
  });

  it("is deterministic and picks the same chords in either language", () => {
    expect(buildQualityQuestions(triads)).toEqual(buildQualityQuestions(triads));

    const en = buildQualityQuestions(triads, "en");
    const de = buildQualityQuestions(triads, "de");
    expect(en.map((question) => question.quality)).toEqual(de.map((question) => question.quality));
    expect(en.map((question) => question.rootPitchClass)).toEqual(de.map((question) => question.rootPitchClass));
  });

  it("asks the arpeggio in root, third, fifth order", () => {
    const questions = buildArpeggioQuestions(arpeggio);

    expect(questions).toHaveLength(arpeggio.rounds);
    for (const question of questions) {
      expect(question.targetPitchClasses).toEqual(chordPitchClasses(question.rootPitchClass, question.quality));
      expect(question.targetPitchClasses).toHaveLength(3);
      expect(new Set(question.targetPitchClasses).size).toBe(3);
    }
  });

  it("refuses a harmony drill without a spec", () => {
    const broken = { ...basic, harmony: undefined };
    expect(() => buildQualityQuestions(broken)).toThrow(/harmony spec/);
  });
});
