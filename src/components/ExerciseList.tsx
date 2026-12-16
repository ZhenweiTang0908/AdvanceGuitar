import type { ExerciseDefinition } from "../types/curriculum";
import { ExerciseCard } from "./ExerciseCard";

export interface ExerciseListProps {
  exercises: readonly ExerciseDefinition[];
  completed: ReadonlySet<string>;
}

/** Exercise cards for the library catalogue; navigation always remembers the library as origin. */
export function ExerciseList({ exercises, completed }: ExerciseListProps) {
  return (
    <div className="exercise-list">
      {exercises.map((exercise) => (
        <ExerciseCard key={exercise.id} exercise={exercise} completed={completed.has(exercise.id)} from="library" />
      ))}
    </div>
  );
}
