import { useState } from "react";
import { PageHeader } from "../components/PageHeader";
import { Fretboard } from "../components/Fretboard";
import { LandscapeToggle } from "../components/LandscapeToggle";
import { playTone, resumeAudio } from "../audio/engine";
import { useI18n, type MessageKey } from "../i18n";
import { FRET_COUNT, noteNameForMidi, type FretPosition } from "../music/fretboard";
import { frequencyForMidi } from "../types/music";

interface PositionOption {
  key: "all" | "first" | "second" | "third";
  from: number;
  to: number;
  labelKey: MessageKey;
}

const POSITIONS: readonly PositionOption[] = [
  { key: "all", from: 0, to: FRET_COUNT, labelKey: "fretboardRangeAll" },
  { key: "first", from: 0, to: 4, labelKey: "fretboardRangeFirst" },
  { key: "second", from: 5, to: 8, labelKey: "fretboardRangeSecond" },
  { key: "third", from: 9, to: 12, labelKey: "fretboardRangeThird" },
];

/**
 * Standalone fretboard tool. It exists so the Fretboard component and its props
 * can be exercised before the exercises start using them.
 */
export function FretboardPage() {
  const { t, language } = useI18n();
  const [active, setActive] = useState<{ string: number; fret: number } | null>(null);
  const [last, setLast] = useState<FretPosition | null>(null);
  const [showNoteNames, setShowNoteNames] = useState(true);
  const [showAccidentals, setShowAccidentals] = useState(false);
  const [position, setPosition] = useState<PositionOption["key"]>("all");

  const positionRange = POSITIONS.find((item) => item.key === position) ?? POSITIONS[0];

  const handlePress = (position: FretPosition) => {
    setActive({ string: position.string, fret: position.fret });
    setLast(position);
    void resumeAudio().then(() => {
      playTone({ midi: position.midi, timbre: "guitar", duration: 1.1, volume: 0.26 });
    });
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow={t("guitarTools")}
        title={t("fretboardTitle")}
        description={t("fretboardDescription")}
        actions={<LandscapeToggle />}
      />

      <Fretboard
        onPress={handlePress}
        active={active}
        showNoteNames={showNoteNames}
        noteRange={{ from: positionRange.from, to: positionRange.to }}
        showAccidentals={showAccidentals}
      />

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
        <div className="button-row fretboard-range" role="group" aria-label={t("fretboardRangeLabel")}>
          <span className="fretboard-range__label">{t("fretboardRangeLabel")}</span>
          {POSITIONS.map((item) => (
            <button
              className={`button ${item.key === position ? "button--secondary" : "button--quiet"}`}
              type="button"
              key={item.key}
              aria-pressed={item.key === position}
              onClick={() => setPosition(item.key)}
            >
              {t(item.labelKey)}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
