import { useI18n } from "../i18n";
import {
  DIFFICULTY_FILTERS,
  SKILL_FILTERS,
  type DifficultyFilter,
  type SkillFilter,
} from "../data/library";
import { DIFFICULTY_LABEL, SKILL_FILTER_LABEL } from "../data/skillLabels";

export interface LibraryFiltersProps {
  skill: SkillFilter;
  difficulty: DifficultyFilter;
  onSkillChange: (skill: SkillFilter) => void;
  onDifficultyChange: (difficulty: DifficultyFilter) => void;
}

/** Skill and difficulty chips that narrow the catalogue. */
export function LibraryFilters({ skill, difficulty, onSkillChange, onDifficultyChange }: LibraryFiltersProps) {
  const { t } = useI18n();

  return (
    <>
      <div className="filter-row" role="group" aria-label={t("filterBySkill")}>
        <span className="filter-row__label">{t("skillLabel")}</span>
        {SKILL_FILTERS.map((item) => (
          <button
            className={skill === item ? "is-active" : ""}
            type="button"
            key={item}
            onClick={() => onSkillChange(item)}
          >
            {t(item === "all" ? "all" : SKILL_FILTER_LABEL[item])}
          </button>
        ))}
      </div>
      <div className="filter-row filter-row--difficulty" role="group" aria-label={t("filterByDifficulty")}>
        <span className="filter-row__label">{t("difficultyLabel")}</span>
        {DIFFICULTY_FILTERS.map((item) => (
          <button
            className={difficulty === item ? "is-active" : ""}
            type="button"
            key={item}
            onClick={() => onDifficultyChange(item)}
          >
            {item === "all" ? t("all") : t(DIFFICULTY_LABEL[item])}
          </button>
        ))}
      </div>
    </>
  );
}
