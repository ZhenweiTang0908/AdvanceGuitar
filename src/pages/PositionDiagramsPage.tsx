import { PageHeader } from "../components/PageHeader";
import { FretDiagram, type FretMark } from "../components/FretDiagram";
import { useI18n } from "../i18n";

interface DiagramExample {
  shape: "C" | "A" | "G" | "E" | "D";
  fromFret: number;
  toFret: number;
  marks: readonly FretMark[];
}

/**
 * Page 5 of the fretboard guide: the five CAGED major-triad shapes shown with
 * D major (D–F♯–A) as the example.
 */
export const CAGED_MAJOR_TRIADS: readonly DiagramExample[] = [
  {
    shape: "C",
    fromFret: 1,
    toFret: 5,
    marks: [
      { string: 5, fret: 5, tone: "R", isRoot: true },
      { string: 4, fret: 4, tone: "3" },
      { string: 3, fret: 2, tone: "5" },
      { string: 2, fret: 3, tone: "R", isRoot: true },
      { string: 1, fret: 2, tone: "3" },
    ],
  },
  {
    shape: "A",
    fromFret: 5,
    toFret: 9,
    marks: [
      { string: 5, fret: 5, tone: "R", isRoot: true },
      { string: 4, fret: 7, tone: "5" },
      { string: 3, fret: 7, tone: "R", isRoot: true },
      { string: 2, fret: 7, tone: "3" },
      { string: 1, fret: 5, tone: "5" },
    ],
  },
  {
    shape: "G",
    fromFret: 6,
    toFret: 10,
    marks: [
      { string: 6, fret: 10, tone: "R", isRoot: true },
      { string: 5, fret: 9, tone: "3" },
      { string: 4, fret: 7, tone: "5" },
      { string: 3, fret: 7, tone: "R", isRoot: true },
      { string: 2, fret: 7, tone: "3" },
      { string: 1, fret: 10, tone: "R", isRoot: true },
    ],
  },
  {
    shape: "E",
    fromFret: 9,
    toFret: 13,
    marks: [
      { string: 6, fret: 10, tone: "R", isRoot: true },
      { string: 5, fret: 12, tone: "5" },
      { string: 4, fret: 12, tone: "R", isRoot: true },
      { string: 3, fret: 11, tone: "3" },
      { string: 2, fret: 10, tone: "5" },
      { string: 1, fret: 10, tone: "R", isRoot: true },
    ],
  },
  {
    shape: "D",
    fromFret: 0,
    toFret: 4,
    marks: [
      { string: 4, fret: 0, tone: "R", isRoot: true },
      { string: 3, fret: 2, tone: "5" },
      { string: 2, fret: 3, tone: "R", isRoot: true },
      { string: 1, fret: 2, tone: "3" },
    ],
  },
];

/**
 * Page 8 of the fretboard guide: the same five CAGED shapes with the third
 * lowered by a semitone, shown as D minor (D–F–A).
 */
export const CAGED_MINOR_TRIADS: readonly DiagramExample[] = [
  {
    shape: "C",
    fromFret: 1,
    toFret: 5,
    marks: [
      { string: 5, fret: 5, tone: "R", isRoot: true },
      { string: 4, fret: 3, tone: "b3" },
      { string: 3, fret: 2, tone: "5" },
      { string: 2, fret: 3, tone: "R", isRoot: true },
      { string: 1, fret: 1, tone: "b3" },
    ],
  },
  {
    shape: "A",
    fromFret: 5,
    toFret: 9,
    marks: [
      { string: 5, fret: 5, tone: "R", isRoot: true },
      { string: 4, fret: 7, tone: "5" },
      { string: 3, fret: 7, tone: "R", isRoot: true },
      { string: 2, fret: 6, tone: "b3" },
      { string: 1, fret: 5, tone: "5" },
    ],
  },
  {
    shape: "G",
    fromFret: 6,
    toFret: 10,
    marks: [
      { string: 6, fret: 10, tone: "R", isRoot: true },
      { string: 5, fret: 8, tone: "b3" },
      { string: 4, fret: 7, tone: "5" },
      { string: 3, fret: 7, tone: "R", isRoot: true },
      { string: 2, fret: 6, tone: "b3" },
      { string: 1, fret: 10, tone: "R", isRoot: true },
    ],
  },
  {
    shape: "E",
    fromFret: 9,
    toFret: 13,
    marks: [
      { string: 6, fret: 10, tone: "R", isRoot: true },
      { string: 5, fret: 12, tone: "5" },
      { string: 4, fret: 12, tone: "R", isRoot: true },
      { string: 3, fret: 10, tone: "b3" },
      { string: 2, fret: 10, tone: "5" },
      { string: 1, fret: 10, tone: "R", isRoot: true },
    ],
  },
  {
    shape: "D",
    fromFret: 0,
    toFret: 4,
    marks: [
      { string: 4, fret: 0, tone: "R", isRoot: true },
      { string: 3, fret: 2, tone: "5" },
      { string: 2, fret: 3, tone: "R", isRoot: true },
      { string: 1, fret: 1, tone: "b3" },
    ],
  },
];

/**
 * CAGED major and minor triad shapes from pages 5 and 8 of the fretboard
 * guide, each in its own fret window with the chord tone named inside the dot.
 */
export function PositionDiagramsPage() {
  const { t } = useI18n();

  return (
    <div className="page">
      <PageHeader eyebrow={t("guitarTools")} title={t("positionDiagramsTitle")} description={t("positionDiagramsDescription")} />

      <section className="content-section">
        <div className="section-heading"><div><h2>{t("cagedMajorTitle")}</h2></div></div>
        <div className="fret-diagram-grid">
          {CAGED_MAJOR_TRIADS.map((example) => (
            <FretDiagram
              key={`major-${example.shape}`}
              label={t("cagedShapeLabel", { shape: example.shape })}
              marks={example.marks}
              fromFret={example.fromFret}
              toFret={example.toFret}
            />
          ))}
        </div>
      </section>

      <section className="content-section">
        <div className="section-heading"><div><h2>{t("cagedMinorTitle")}</h2></div></div>
        <div className="fret-diagram-grid">
          {CAGED_MINOR_TRIADS.map((example) => (
            <FretDiagram
              key={`minor-${example.shape}`}
              label={t("cagedShapeLabel", { shape: example.shape })}
              marks={example.marks}
              fromFret={example.fromFret}
              toFret={example.toFret}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
