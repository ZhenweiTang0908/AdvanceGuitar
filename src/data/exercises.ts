import type { CurriculumDay, ExerciseDefinition, ExerciseDifficulty } from "../types/curriculum";
import type { NoteName, SkillDomain, Timbre } from "../types/music";
import { CHORD_QUALITIES } from "../music/chords";

function earDifficulty(pool: readonly NoteName[]): ExerciseDifficulty {
  if (pool.length <= 3) return "easy";
  if (pool.length <= 4) return "medium";
  return "hard";
}

function phraseDifficulty(length: number): ExerciseDifficulty {
  if (length <= 3) return "easy";
  if (length <= 4) return "medium";
  return "hard";
}

function poolForDay(day: number): readonly NoteName[] {
  if (day <= 7) return ["C", "E", "G"];
  if (day === 8) return ["C", "D", "E", "G"];
  if (day === 9) return ["C", "D", "E", "G"];
  return ["C", "D", "E", "G", "A"];
}

function phraseLengthForDay(day: number): number {
  if (day <= 2) return 2;
  if (day <= 7) return 3;
  if (day <= 14) return 4;
  const lengths: Record<number, number> = { 15: 4, 16: 5, 17: 5, 18: 5, 19: 4, 20: 6, 21: 5, 22: 5, 23: 6, 24: 6, 25: 5, 26: 5, 27: 6, 28: 5 };
  return lengths[day] ?? 5;
}

function timbresForDay(day: number): readonly Timbre[] {
  if (day <= 7) return ["piano"];
  if (day <= 14) return ["piano", "guitar"];
  return ["piano", "guitar", "pure"];
}

function exerciseId(day: number, skill: SkillDomain): string {
  return `day-${day}-${skill}`;
}

export function buildDayExercises(day: CurriculumDay): ExerciseDefinition[] {
  const pool = poolForDay(day.day);
  const phraseLength = phraseLengthForDay(day.day);
  const common = {
    day: day.day,
    notePool: pool,
    phraseLength,
    timbres: timbresForDay(day.day),
    assessment: day.assessment,
  };

  return [
    { ...common, id: exerciseId(day.day, "fretboard"), title: "指板定位", description: "在第二弦旋律音与第六弦根音之间双向转换。", skill: "fretboard", rounds: 8, difficulty: "medium" },
    { ...common, id: exerciseId(day.day, "ear"), title: "单音听辨", description: "听定调与目标音，先哼，再在琴上找，并记录方向。", skill: "ear", rounds: day.assessment ? 10 : 8, difficulty: earDifficulty(pool) },
    { ...common, id: exerciseId(day.day, "phrase"), title: day.day >= 20 ? "六音短句" : "旋律复现", description: "从少到多复现陌生短句，逐个提交音高顺序。", skill: "phrase", rounds: day.assessment ? 3 : 5, difficulty: phraseDifficulty(phraseLength) },
    { ...common, id: exerciseId(day.day, "chord"), title: "和弦推导", description: "根据根音、大小性质和 E/Em 型手型解释和弦。", skill: "chord", rounds: day.assessment ? 5 : 4, difficulty: "medium" },
  ];
}

export const dayExercises: readonly ExerciseDefinition[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28]
  .flatMap((day) => {
    const pool = poolForDay(day);
    const phraseLength = phraseLengthForDay(day);
    const common = {
      day,
      notePool: pool,
      phraseLength,
      timbres: timbresForDay(day),
      assessment: [7, 14, 21, 25, 28].includes(day),
      };
    return [
      { ...common, id: exerciseId(day, "fretboard"), title: "指板定位", description: "第二弦旋律音与第六弦根音的双向定位。", skill: "fretboard" as const, rounds: 8, difficulty: "medium" as const },
      { ...common, id: exerciseId(day, "ear"), title: "单音听辨", description: "听定调、目标音和方向反馈。", skill: "ear" as const, rounds: 8, difficulty: earDifficulty(pool) },
      { ...common, id: exerciseId(day, "phrase"), title: "旋律复现", description: "复现陌生短句并核对音高顺序。", skill: "phrase" as const, rounds: 5, difficulty: phraseDifficulty(phraseLength) },
      { ...common, id: exerciseId(day, "chord"), title: "和弦推导", description: "根据根音和大、小性质推导可移动手型。", skill: "chord" as const, rounds: 4, difficulty: "medium" as const },
    ];
  });

/**
 * Harmony drills stand on their own: they are not bound to a curriculum day, so
 * `day` stays 0 and the library lists them next to the day exercises. They carry
 * an empty note pool because their questions come from `data/harmony`.
 */
export const harmonyExercises: readonly ExerciseDefinition[] = [
  {
    id: "harmony-quality-major-minor",
    day: 0,
    title: "和弦性质 · 大小三和弦",
    description: "听一个三和弦，只判断它是大三和弦还是小三和弦。",
    skill: "harmony",
    rounds: 8,
    notePool: [],
    phraseLength: 0,
    timbres: ["piano"],
    assessment: false,
    difficulty: "easy",
    harmony: { mode: "quality", qualities: ["major", "minor"] },
  },
  {
    id: "harmony-quality-triads",
    day: 0,
    title: "和弦性质 · 四种三和弦",
    description: "在大、小、减、增四种三和弦中辨认听到的性质。",
    skill: "harmony",
    rounds: 8,
    notePool: [],
    phraseLength: 0,
    timbres: ["piano"],
    assessment: false,
    difficulty: "medium",
    harmony: { mode: "quality", qualities: CHORD_QUALITIES },
  },
  {
    id: "harmony-arpeggio-triads",
    day: 0,
    title: "琶音构唱 · 三和弦",
    description: "听一个三和弦，按根音、三音、五音的顺序在琴上把它弹出来。",
    skill: "harmony",
    rounds: 6,
    notePool: [],
    phraseLength: 0,
    timbres: ["piano"],
    assessment: false,
    difficulty: "medium",
    harmony: { mode: "arpeggio", qualities: ["major", "minor"] },
  },
  {
    id: "harmony-strum-major-minor",
    day: 0,
    title: "和弦性质 · 扫弦构唱（大小）",
    description: "听一个三和弦，在琴上扫出相同性质的和弦。",
    skill: "harmony",
    rounds: 8,
    notePool: [],
    phraseLength: 0,
    timbres: ["piano"],
    assessment: false,
    difficulty: "medium",
    harmony: { mode: "strum", qualities: ["major", "minor"] },
  },
  {
    id: "harmony-strum-triads",
    day: 0,
    title: "和弦性质 · 扫弦构唱（四种）",
    description: "在大、小、减、增四种三和弦中听辨，并在琴上扫出相同性质。",
    skill: "harmony",
    rounds: 8,
    notePool: [],
    phraseLength: 0,
    timbres: ["piano"],
    assessment: false,
    difficulty: "hard",
    harmony: { mode: "strum", qualities: CHORD_QUALITIES },
  },
];

/**
 * Fretboard drills taken from the first two pages of the fretboard guide. Each
 * round marks one reference key on the neck and asks for another position by
 * musical relationship: identical note names on the outer strings, the 12th
 * fret octave, or an octave shape across two strings.
 */
export const fretboardDrills: readonly ExerciseDefinition[] = [
  {
    id: "fretboard-drill-outer-strings",
    day: 0,
    title: "外弦同音 · 一弦与六弦",
    description: "指板上标出一个键，在另一根外弦上找到同音名的键。",
    skill: "fretboard",
    rounds: 8,
    notePool: [],
    phraseLength: 0,
    timbres: [],
    assessment: false,
    difficulty: "easy",
    fretboard: { mode: "outer-strings" },
  },
  {
    id: "fretboard-drill-twelfth-fret",
    day: 0,
    title: "12 品八度",
    description: "指板上标出一个空弦键，在同一根弦的 12 品找到高八度的同名音。",
    skill: "fretboard",
    rounds: 6,
    notePool: [],
    phraseLength: 0,
    timbres: [],
    assessment: false,
    difficulty: "easy",
    fretboard: { mode: "twelfth-fret" },
  },
  {
    id: "fretboard-drill-octave-no-b",
    day: 0,
    title: "八度形状 · 不经过 B 弦",
    description: "根据已标出的键，跨过一根不经过 B 弦的弦，移动 2 品找到同名高/低八度音。",
    skill: "fretboard",
    rounds: 8,
    notePool: [],
    phraseLength: 0,
    timbres: [],
    assessment: false,
    difficulty: "easy",
    fretboard: { mode: "octave-no-b" },
  },
  {
    id: "fretboard-drill-octave-b",
    day: 0,
    title: "八度形状 · 经过 B 弦",
    description: "根据已标出的键，跨过一根经过 B 弦的弦，移动 3 品找到同名高/低八度音。",
    skill: "fretboard",
    rounds: 8,
    notePool: [],
    phraseLength: 0,
    timbres: [],
    assessment: false,
    difficulty: "easy",
    fretboard: { mode: "octave-b" },
  },
  {
    id: "fretboard-drill-octave-mixed",
    day: 0,
    title: "八度形状 · 综合",
    description: "综合练习八度形状：根据已标出的键，找到高或低八度的同名音。",
    skill: "fretboard",
    rounds: 8,
    notePool: [],
    phraseLength: 0,
    timbres: [],
    assessment: false,
    difficulty: "easy",
    fretboard: { mode: "octave-mixed" },
  },
  {
    id: "fretboard-drill-all-rules",
    day: 0,
    title: "综合规律 · 全部混合",
    description: "在一组题中混合外弦同音、12 品八度和两种八度形状。",
    skill: "fretboard",
    rounds: 8,
    notePool: [],
    phraseLength: 0,
    timbres: [],
    assessment: false,
    difficulty: "easy",
    fretboard: { mode: "all-rules", mix: "standard" },
  },
  {
    id: "fretboard-drill-all-rules-balanced",
    day: 0,
    title: "综合规律 · 均衡混合",
    description: "外弦同音、12 品八度和两种八度形状各出现 2 题。",
    skill: "fretboard",
    rounds: 8,
    notePool: [],
    phraseLength: 0,
    timbres: [],
    assessment: false,
    difficulty: "easy",
    fretboard: { mode: "all-rules", mix: "balanced" },
  },
  {
    id: "fretboard-drill-all-rules-octave",
    day: 0,
    title: "综合规律 · 八度重点",
    description: "以两种八度形状为重点，同时保留外弦同音和 12 品八度。",
    skill: "fretboard",
    rounds: 8,
    notePool: [],
    phraseLength: 0,
    timbres: [],
    assessment: false,
    difficulty: "easy",
    fretboard: { mode: "all-rules", mix: "octave-focus" },
  },
];

export const allExercises: readonly ExerciseDefinition[] = [...dayExercises, ...harmonyExercises, ...fretboardDrills];

export function getExercise(id: string): ExerciseDefinition | undefined {
  return allExercises.find((exercise) => exercise.id === id);
}

export function getExercisesForDay(day: number): readonly ExerciseDefinition[] {
  return dayExercises.filter((exercise) => exercise.day === day);
}
