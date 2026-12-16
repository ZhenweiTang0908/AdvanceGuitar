import { useState } from "react";
import { allExercises } from "../data/exercises";
import { filterExercises, type DifficultyFilter, type SkillFilter } from "../data/library";
import { useProgress } from "../progress/ProgressProvider";
import { completedExerciseIds } from "../progress/selectors";
import { ExerciseList } from "./ExerciseList";
import { LibraryFilters } from "./LibraryFilters";

/** The catalogue part of the practice library: filters plus the filtered exercise cards. */
export function ExerciseBrowser() {
  const { snapshot } = useProgress();
  const [skill, setSkill] = useState<SkillFilter>("all");
  const [difficulty, setDifficulty] = useState<DifficultyFilter>("all");
  const completed = completedExerciseIds(snapshot);
  const exercises = filterExercises(allExercises, { skill, difficulty });

  return (
    <>
      <LibraryFilters
        skill={skill}
        difficulty={difficulty}
        onSkillChange={setSkill}
        onDifficultyChange={setDifficulty}
      />
      <ExerciseList exercises={exercises} completed={completed} />
    </>
  );
}
