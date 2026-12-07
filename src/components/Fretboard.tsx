import { Fragment } from "react";
import { useI18n } from "../i18n";
import { FRET_COUNT, midiForPosition, noteNameForMidi, tuningForString, type FretPosition } from "../music/fretboard";

export interface FretboardProps {
  /** Called with the tapped position. The component itself never makes sound. */
  onPress?: (position: FretPosition) => void;
  /** MIDI numbers rendered with a highlight ring. */
  highlighted?: readonly number[];
  /** Currently pressed position, shown as a filled cell. */
  active?: { string: number; fret: number } | null;
  showNoteNames?: boolean;
}

const STRINGS = [6, 5, 4, 3, 2, 1] as const;
const MARKER_FRETS: readonly (readonly [number, number])[] = [[3, 1], [5, 1], [7, 1], [9, 1], [12, 2]];

export function Fretboard({ onPress, highlighted = [], active = null, showNoteNames = true }: FretboardProps) {
  const { t, language } = useI18n();
  const highlightedSet = new Set(highlighted);

  return (
    <div className="fretboard-shell">
      <div className="fretboard" role="group" aria-label={t("fretboardTitle")}>
        {STRINGS.map((string) => (
          <Fragment key={string}>
            <div className="fretboard__label" style={{ gridColumn: 1, gridRow: 7 - string }}>
              <span>{string}</span>
              <small>{noteNameForMidi(tuningForString(string), language)}</small>
            </div>
            {Array.from({ length: FRET_COUNT + 1 }, (_, fret) => {
              const midi = midiForPosition(string, fret);
              const isActive = active?.string === string && active.fret === fret;
              const isHighlighted = highlightedSet.has(midi);
              const className = [
                "fretboard__cell",
                fret === 0 ? "fretboard__cell--open" : "",
                isActive ? "is-active" : "",
                isHighlighted ? "is-highlighted" : "",
              ].filter(Boolean).join(" ");

              return (
                <button
                  key={fret}
                  type="button"
                  className={className}
                  style={{ gridColumn: fret + 2, gridRow: 7 - string }}
                  onClick={() => onPress?.({ string, fret, midi })}
                  aria-label={t("fretboardCell", { string, fret, note: noteNameForMidi(midi, language) })}
                >
                  {showNoteNames ? noteNameForMidi(midi, language) : null}
                </button>
              );
            })}
          </Fragment>
        ))}
        {MARKER_FRETS.map(([fret, dots]) => (
          <div
            key={`marker-${fret}`}
            className="fretboard__marker"
            style={{ gridColumn: fret + 2, gridRow: "1 / span 6" }}
            aria-hidden="true"
          >
            {Array.from({ length: dots }, (_, index) => <span key={index} />)}
          </div>
        ))}
      </div>
    </div>
  );
}
