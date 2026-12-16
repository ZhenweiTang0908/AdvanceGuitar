import { Fragment } from "react";
import { useI18n } from "../i18n";
import { pitchClassName, tuningForString } from "../music/fretboard";

export interface FretMark {
  /** 6 = low E, 1 = high E. */
  string: number;
  /** 0 = open string; 1 and up = fret number. */
  fret: number;
  /** Optional role label drawn inside the dot, e.g. "R", "3", "b3", or "5". */
  tone?: string;
  /** Root markers use the accent colour, as in the guide's chord shapes. */
  isRoot?: boolean;
}

export interface FretDiagramProps {
  /** Positions to mark: fretted ones get a black dot, open strings a circle above the nut. */
  marks?: readonly FretMark[];
  /** First fret shown. 0 includes the nut and the open-string row. Defaults to 0. */
  fromFret?: number;
  /** Last fret shown. Defaults to 4 (first position). */
  toFret?: number;
  /** Caption shown above the board, e.g. "E" or "Em". */
  label?: string;
}

const STRINGS = [6, 5, 4, 3, 2, 1] as const;
const DEFAULT_FROM_FRET = 0;
const DEFAULT_TO_FRET = 4;

function markKey(string: number, fret: number): string {
  return `${string}:${fret}`;
}

function dotClassName(mark: FretMark): string {
  return [
    "fret-diagram__dot",
    mark.tone ? "fret-diagram__dot--labeled" : "",
    mark.isRoot ? "fret-diagram__dot--root" : "",
  ].filter(Boolean).join(" ");
}

/**
 * Vertical position diagram (chord-box style) for a short window of frets.
 * Strings run left to right from the low E to the high E and the frets run
 * top to bottom. Fretted positions are solid black dots; open strings, when
 * the window starts at the nut, are hollow circles above it.
 */
export function FretDiagram({ marks = [], fromFret = DEFAULT_FROM_FRET, toFret = DEFAULT_TO_FRET, label }: FretDiagramProps) {
  const { t, language } = useI18n();
  const start = Math.max(0, Math.floor(fromFret));
  const end = Math.max(start, Math.floor(toFret));

  // Keep one entry per position, ignore anything outside the board window.
  const shown = [...new Map(
    marks
      .filter((mark) => mark.string >= 1 && mark.string <= 6 && mark.fret >= start && mark.fret <= end)
      .map((mark) => [markKey(mark.string, mark.fret), mark]),
  ).values()];
  const pressed = new Map(shown.filter((mark) => mark.fret > 0).map((mark) => [markKey(mark.string, mark.fret), mark]));
  const open = new Map(shown.filter((mark) => mark.fret === 0).map((mark) => [mark.string, mark]));

  const firstFret = Math.max(1, start);
  const frets = Array.from({ length: Math.max(0, end - firstFret + 1) }, (_, index) => firstFret + index);

  const described = [...shown]
    .sort((left, right) => right.string - left.string || left.fret - right.fret)
    .map((mark) => `${mark.fret === 0
      ? t("fretDiagramOpen", { string: mark.string })
      : t("fretboardPosition", { string: mark.string, fret: mark.fret })}${mark.tone ? ` (${mark.tone})` : ""}`)
    .join(", ");
  const ariaLabel = [label, described].filter(Boolean).join(": ") || t("positionDiagramsTitle");

  return (
    <figure className="fret-diagram">
      {label ? <figcaption className="fret-diagram__label">{label}</figcaption> : null}
      <div className="fret-diagram__grid" role="img" aria-label={ariaLabel}>
        <span className="fret-diagram__corner" aria-hidden="true" />
        {STRINGS.map((string) => (
          <span key={`string-${string}`} className="fret-diagram__string-label" aria-hidden="true">
            <span>{string}</span>
            <small>{pitchClassName(tuningForString(string), language)}</small>
          </span>
        ))}
        {start === 0 ? (
          <>
            <span className="fret-diagram__fret-number" aria-hidden="true">0</span>
            {STRINGS.map((string) => {
              const openMark = open.get(string);
              return (
                <span key={`open-${string}`} className="fret-diagram__open-cell" aria-hidden="true">
                  {openMark ? (
                    openMark.tone || openMark.isRoot
                      ? <span className={dotClassName(openMark)}>{openMark.tone ?? ""}</span>
                      : <span className="fret-diagram__open" />
                  ) : null}
                </span>
              );
            })}
          </>
        ) : null}
        {frets.map((fret) => (
          <Fragment key={`fret-${fret}`}>
            <span className="fret-diagram__fret-number" aria-hidden="true">{fret}</span>
            {STRINGS.map((string) => {
              const isFirstFret = fret === firstFret;
              const className = [
                "fret-diagram__cell",
                isFirstFret && start === 0 ? "fret-diagram__cell--nut" : "",
                isFirstFret && start > 0 ? "fret-diagram__cell--top" : "",
              ].filter(Boolean).join(" ");
              const pressedMark = pressed.get(markKey(string, fret));
              return (
                <span key={`cell-${string}-${fret}`} className={className} aria-hidden="true">
                  {pressedMark ? <span className={dotClassName(pressedMark)}>{pressedMark.tone ?? ""}</span> : null}
                </span>
              );
            })}
          </Fragment>
        ))}
      </div>
    </figure>
  );
}
