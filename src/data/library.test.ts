import { describe, expect, it } from "vitest";
import type { ExerciseDefinition } from "../types/curriculum";
import type { SkillDomain } from "../types/music";
import { allExercises } from "./exercises";
import { DIFFICULTY_FILTERS, SKILL_FILTERS, filterExercises } from "./library";
import { DIFFICULTY_LABEL, SKILL_FILTER_LABEL } from "./skillLabels";

function exercise(id: string, skill: SkillDomain, difficulty: ExerciseDefinition["difficulty"]): ExerciseDefinition {
  return {
    id,
    day: 1,
    title: id,
    description: "",
    skill,
    rounds: 1,
    notePool: [],
    phraseLength: 0,
    timbres: [],
    assessment: false,
    difficulty,
  };
}

const catalogue: readonly ExerciseDefinition[] = [
  exercise("ear-easy", "ear", "easy"),
  exercise("phrase-medium", "phrase", "medium"),
  exercise("fretboard-hard", "fretboard", "hard"),
  exercise("fretboard-easy", "fretboard", "easy"),
];

describe("library filters", () => {
  it("offers every skill and difficulty in label-table order", () => {
    expect(SKILL_FILTERS).toEqual(["all", ...Object.keys(SKILL_FILTER_LABEL)]);
    expect(DIFFICULTY_FILTERS).toEqual(["all", ...Object.keys(DIFFICULTY_LABEL)]);
  });

  it("returns the whole catalogue when neither axis is chosen", () => {
    expect(filterExercises(catalogue, { skill: "all", difficulty: "all" })).toEqual(catalogue);
    expect(filterExercises(allExercises, { skill: "all", difficulty: "all" })).toEqual(allExercises);
  });

  it("narrows by skill", () => {
    expect(filterExercises(catalogue, { skill: "fretboard", difficulty: "all" }).map((item) => item.id))
      .toEqual(["fretboard-hard", "fretboard-easy"]);
  });

  it("narrows by difficulty", () => {
    expect(filterExercises(catalogue, { skill: "all", difficulty: "easy" }).map((item) => item.id))
      .toEqual(["ear-easy", "fretboard-easy"]);
  });

  it("combines both axes", () => {
    expect(filterExercises(catalogue, { skill: "fretboard", difficulty: "easy" }).map((item) => item.id))
      .toEqual(["fretboard-easy"]);
    expect(filterExercises(catalogue, { skill: "ear", difficulty: "hard" })).toEqual([]);
  });
});
