import { PageHeader } from "../components/PageHeader";
import { FretDiagram, type FretMark } from "../components/FretDiagram";
import { useI18n } from "../i18n";

interface DiagramExample {
  label: string;
  fromFret: number;
  toFret: number;
  marks: readonly FretMark[];
}

/** Open-position chords in the first four frets, with open strings marked. */
const FIRST_POSITION: readonly DiagramExample[] = [
  {
    label: "E",
    fromFret: 0,
    toFret: 4,
    marks: [
      { string: 6, fret: 0 }, { string: 5, fret: 2 }, { string: 4, fret: 2 },
      { string: 3, fret: 1 }, { string: 2, fret: 0 }, { string: 1, fret: 0 },
    ],
  },
  {
    label: "Em",
    fromFret: 0,
    toFret: 4,
    marks: [
      { string: 6, fret: 0 }, { string: 5, fret: 2 }, { string: 4, fret: 2 },
      { string: 3, fret: 0 }, { string: 2, fret: 0 }, { string: 1, fret: 0 },
    ],
  },
  {
    label: "Am",
    fromFret: 0,
    toFret: 4,
    marks: [
      { string: 5, fret: 0 }, { string: 4, fret: 2 }, { string: 3, fret: 2 },
      { string: 2, fret: 1 }, { string: 1, fret: 0 },
    ],
  },
  {
    label: "C",
    fromFret: 0,
    toFret: 4,
    marks: [
      { string: 5, fret: 3 }, { string: 4, fret: 2 }, { string: 3, fret: 0 },
      { string: 2, fret: 1 }, { string: 1, fret: 0 },
    ],
  },
];

/** Barre shapes shown only inside their fret window (frets 5 to 8). */
const HIGHER_POSITIONS: readonly DiagramExample[] = [
  {
    label: "A",
    fromFret: 5,
    toFret: 8,
    marks: [
      { string: 6, fret: 5 }, { string: 5, fret: 7 }, { string: 4, fret: 7 },
      { string: 3, fret: 6 }, { string: 2, fret: 5 }, { string: 1, fret: 5 },
    ],
  },
  {
    label: "D",
    fromFret: 5,
    toFret: 8,
    marks: [
      { string: 6, fret: 5 }, { string: 5, fret: 5 }, { string: 4, fret: 7 },
      { string: 3, fret: 7 }, { string: 2, fret: 6 }, { string: 1, fret: 5 },
    ],
  },
];

/**
 * Temporary showcase for the vertical FretDiagram: first position with open
 * strings, and a higher window that starts at the fifth fret.
 */
export function PositionDiagramsPage() {
  const { t } = useI18n();

  return (
    <div className="page">
      <PageHeader eyebrow={t("audioTools")} title={t("positionDiagramsTitle")} description={t("positionDiagramsDescription")} />

      <section className="content-section">
        <div className="section-heading"><div><h2>{t("firstPositionTitle")}</h2></div></div>
        <div className="fret-diagram-grid">
          {FIRST_POSITION.map((example) => (
            <FretDiagram
              key={example.label}
              label={example.label}
              marks={example.marks}
              fromFret={example.fromFret}
              toFret={example.toFret}
            />
          ))}
        </div>
      </section>

      <section className="content-section">
        <div className="section-heading"><div><h2>{t("higherPositionsTitle")}</h2></div></div>
        <div className="fret-diagram-grid">
          {HIGHER_POSITIONS.map((example) => (
            <FretDiagram
              key={example.label}
              label={example.label}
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
