import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import { Link } from "react-router-dom";
import type { ExerciseDefinition } from "../types/curriculum";
import { DIFFICULTY_LABEL, EXERCISE_TITLE, SKILL_LABEL } from "../data/skillLabels";
import { useI18n } from "../i18n";

interface ExerciseCardProps {
  exercise: ExerciseDefinition;
  completed?: boolean;
  day?: number;
  /** Marks links opened from the practice library so the exercise can return there. */
  from?: "library";
}

export function ExerciseCard({ exercise, completed = false, day, from }: ExerciseCardProps) {
  const { t } = useI18n();
  const skillLabel = t(SKILL_LABEL[exercise.skill]);
  // Harmony and fretboard drills are not part of a day lesson, so they carry their own title.
  const titleKey = EXERCISE_TITLE[exercise.id];
  const title = titleKey ? t(titleKey) : skillLabel;
  const params = new URLSearchParams();
  if (day) params.set("day", String(day));
  if (from) params.set("from", from);
  const query = params.toString();
  return (
    <Link className={`exercise-card${completed ? " is-complete" : ""}`} to={`/exercise/${exercise.id}${query ? `?${query}` : ""}`}>
      <span className="exercise-card__status">
        {completed ? <CheckCircle2 aria-hidden="true" size={18} /> : <Circle aria-hidden="true" size={18} />}
      </span>
      <span className="exercise-card__copy">
        <small>{skillLabel} · {t(DIFFICULTY_LABEL[exercise.difficulty])}</small>
        <strong>{title}</strong>
      </span>
      <span className="exercise-card__meta">{t("roundCount", { count: exercise.rounds })} <ArrowRight aria-hidden="true" size={16} /></span>
    </Link>
  );
}
