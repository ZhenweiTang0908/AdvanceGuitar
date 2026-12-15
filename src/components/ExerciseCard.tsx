import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import { Link } from "react-router-dom";
import type { ExerciseDefinition } from "../types/curriculum";
import { EXERCISE_TITLE, SKILL_LABEL } from "../data/skillLabels";
import { useI18n } from "../i18n";

interface ExerciseCardProps {
  exercise: ExerciseDefinition;
  completed?: boolean;
  day?: number;
}

export function ExerciseCard({ exercise, completed = false, day }: ExerciseCardProps) {
  const { t } = useI18n();
  const skillLabel = t(SKILL_LABEL[exercise.skill]);
  // Harmony drills are not part of a day lesson, so they carry their own title.
  const titleKey = EXERCISE_TITLE[exercise.id];
  const title = titleKey ? t(titleKey) : skillLabel;
  return (
    <Link className={`exercise-card${completed ? " is-complete" : ""}`} to={`/exercise/${exercise.id}${day ? `?day=${day}` : ""}`}>
      <span className="exercise-card__status">
        {completed ? <CheckCircle2 aria-hidden="true" size={18} /> : <Circle aria-hidden="true" size={18} />}
      </span>
      <span className="exercise-card__copy">
        <small>{skillLabel}</small>
        <strong>{title}</strong>
      </span>
      <span className="exercise-card__meta">{t("roundCount", { count: exercise.rounds })} <ArrowRight aria-hidden="true" size={16} /></span>
    </Link>
  );
}
