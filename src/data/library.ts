import type { ExerciseDefinition } from "../types/curriculum";
import type { ExerciseDifficulty } from "../types/curriculum";
import type { SkillDomain } from "../types/music";
import { DIFFICULTY_LABEL, SKILL_FILTER_LABEL } from "./skillLabels";

export type SkillFilter = "all" | SkillDomain;
export type DifficultyFilter = "all" | ExerciseDifficulty;

/** Options follow the skill and difficulty label tables, so a new domain shows up automatically. */
export const SKILL_FILTERS: readonly SkillFilter[] = [
  "all",
  ...(Object.keys(SKILL_FILTER_LABEL) as SkillDomain[]),
];
export const DIFFICULTY_FILTERS: readonly DifficultyFilter[] = [
  "all",
  ...(Object.keys(DIFFICULTY_LABEL) as ExerciseDifficulty[]),
];

export interface ExerciseFilter {
  skill: SkillFilter;
  difficulty: DifficultyFilter;
}

/** Catalogue filter: "all" matches everything, otherwise the exercise must match on every chosen axis. */
export function filterExercises(
  exercises: readonly ExerciseDefinition[],
  { skill, difficulty }: ExerciseFilter,
): readonly ExerciseDefinition[] {
  return exercises.filter((exercise) =>
    (skill === "all" || exercise.skill === skill)
    && (difficulty === "all" || exercise.difficulty === difficulty));
}
