import { useState } from "react";
import { PageHeader } from "../components/PageHeader";
import { Fretboard } from "../components/Fretboard";
import { playTone, resumeAudio } from "../audio/engine";
import { useI18n } from "../i18n";
import { FRET_COUNT, midiForPosition, noteNameForMidi, type FretPosition } from "../music/fretboard";
import { frequencyForMidi } from "../types/music";

/**
 * Standalone fretboard tool. It exists so the Fretboard component and its props
 * can be exercised before the exercises start using them.
 */
export function FretboardPage() {
  const { t, language } = useI18n();
  const [active, setActive] = useState<{ string: number; fret: number } | null>(null);
  const [last, setLast] = useState<FretPosition | null>(null);
  const [highlighted, setHighlighted] = useState<readonly number[]>([]);
  const [showNoteNames, setShowNoteNames] = useState(true);
  const [showAccidentals, setShowAccidentals] = useState(false);

  const handlePress = (position: FretPosition) => {
    setActive({ string: position.string, fret: position.fret });
    setLast(position);
    void resumeAudio().then(() => {
      playTone({ midi: position.midi, timbre: "guitar", duration: 1.1, volume: 0.26 });
    });
  };

  const highlightEveryC = () => {
    const midis: number[] = [];
    for (let string = 6; string >= 1; string -= 1) {
      for (let fret = 0; fret <= FRET_COUNT; fret += 1) {
        const midi = midiForPosition(string, fret);
        if (midi % 12 === 0) midis.push(midi);
      }
    }
    setHighlighted(midis);
  };

  return (
    <div className="page">
      <PageHeader eyebrow={t("guitarTools")} title={t("fretboardTitle")} description={t("fretboardDescription")} />

      <Fretboard onPress={handlePress} active={active} highlighted={highlighted} showNoteNames={showNoteNames} showAccidentals={showAccidentals} />

      <div className="fretboard-readout">
        {last ? (
          <>
            <strong>{noteNameForMidi(last.midi, language)}</strong>
            <span>{t("fretboardPosition", { string: last.string, fret: last.fret })}</span>
            <span>{frequencyForMidi(last.midi).toFixed(2)} Hz</span>
          </>
        ) : (
          <span>{t("fretboardWaiting")}</span>
        )}
      </div>

      <section className="panel fretboard-test">
        <div className="button-row">
          <button className="button button--secondary" type="button" onClick={highlightEveryC}>
            {t("fretboardHighlightC")}
          </button>
          <button className="button button--quiet" type="button" onClick={() => setHighlighted([])}>
            {t("fretboardClearHighlight")}
          </button>
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={showNoteNames}
              onChange={(event) => setShowNoteNames(event.target.checked)}
            />
            {t("fretboardShowNames")}
          </label>
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={showAccidentals}
              onChange={(event) => setShowAccidentals(event.target.checked)}
            />
            {t("fretboardShowAccidentals")}
          </label>
        </div>
      </section>
    </div>
  );
}
