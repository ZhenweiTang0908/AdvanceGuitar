import { Fragment, useEffect, useRef } from "react";
import { useI18n } from "../i18n";
import { FRET_COUNT, midiForPosition, noteNameForMidi, pitchClassName, tuningForString, type FretPosition } from "../music/fretboard";

export interface FretboardProps {
  /** Called with the tapped position. The component itself never makes sound. */
  onPress?: (position: FretPosition) => void;
  /** MIDI numbers rendered with a highlight ring. */
  highlighted?: readonly number[];
  /** Currently pressed position, shown as a filled cell. */
  active?: { string: number; fret: number } | null;
  /** Position of a marked key the learner works from, shown with its note name. */
  reference?: { string: number; fret: number } | null;
  /** Position to mark as the correct answer. */
  target?: { string: number; fret: number } | null;
  showNoteNames?: boolean;
  /** When false, positions whose name carries a sharp are left blank. */
  showAccidentals?: boolean;
}

// Top to bottom: high E to low E, like tablature.
const STRINGS = [1, 2, 3, 4, 5, 6] as const;
const FRET_NUMBERS = Array.from({ length: FRET_COUNT + 1 }, (_, fret) => fret);
const MARKER_FRETS: readonly (readonly [number, number])[] = [[3, 1], [5, 1], [7, 1], [9, 1], [12, 2]];

export function Fretboard({ onPress, highlighted = [], active = null, reference = null, target = null, showNoteNames = true, showAccidentals = true }: FretboardProps) {
  const { t, language } = useI18n();
  const highlightedSet = new Set(highlighted);
  const shellRef = useRef<HTMLDivElement | null>(null);

  // Bring a revealed answer into view on narrow screens, where the neck scrolls.
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell || !target) return;
    const cell = shell.querySelector<HTMLElement>(`[data-position="${target.string}-${target.fret}"]`);
    if (!cell) return;
    shell.scrollLeft = cell.offsetLeft - (shell.clientWidth - cell.offsetWidth) / 2;
  }, [target?.string, target?.fret]);

  return (
    <div className="fretboard-shell" ref={shellRef}>
      <div className="fretboard" role="group" aria-label={t("fretboardTitle")}>
        <div className="fretboard__corner" style={{ gridColumn: 1, gridRow: 1 }} aria-hidden="true" />
        {FRET_NUMBERS.map((fret) => (
          <div key={`fret-number-${fret}`} className="fretboard__fret" style={{ gridColumn: fret + 2, gridRow: 1 }} aria-hidden="true">
            {fret}
          </div>
        ))}
        {STRINGS.map((string) => (
          <Fragment key={string}>
            <div className="fretboard__label" style={{ gridColumn: 1, gridRow: string + 1 }}>
              <span>{string}</span>
              <small>{pitchClassName(tuningForString(string), language)}</small>
            </div>
            {Array.from({ length: FRET_COUNT + 1 }, (_, fret) => {
              const midi = midiForPosition(string, fret);
              const isActive = active?.string === string && active.fret === fret;
              const isHighlighted = highlightedSet.has(midi);
              const isReference = reference?.string === string && reference.fret === fret;
              const isTarget = target?.string === string && target.fret === fret;
              const label = pitchClassName(midi, language);
              // A marked reference key stays readable even when the rest of the neck is closed book.
              const showLabel = isReference || (showNoteNames && (showAccidentals || !label.includes("#")));
              const className = [
                "fretboard__cell",
                fret === 0 ? "fretboard__cell--open" : "",
                isActive ? "is-active" : "",
                isHighlighted ? "is-highlighted" : "",
                isReference ? "is-reference" : "",
                isTarget ? "is-target" : "",
              ].filter(Boolean).join(" ");

              return (
                <button
                  key={fret}
                  type="button"
                  className={className}
                  data-position={`${string}-${fret}`}
                  style={{ gridColumn: fret + 2, gridRow: string + 1 }}
                  onClick={() => onPress?.({ string, fret, midi })}
                  aria-label={t("fretboardCell", { string, fret, note: noteNameForMidi(midi, language) })}
                >
                  {showLabel ? label : null}
                </button>
              );
            })}
          </Fragment>
        ))}
        {MARKER_FRETS.map(([fret, dots]) => (
          <div
            key={`marker-${fret}`}
            className="fretboard__marker"
            style={{ gridColumn: fret + 2, gridRow: "2 / span 6" }}
            aria-hidden="true"
          >
            {Array.from({ length: dots }, (_, index) => <span key={index} />)}
          </div>
        ))}
      </div>
    </div>
  );
}
