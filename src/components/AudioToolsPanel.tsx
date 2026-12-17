import { useEffect, useRef, useState } from "react";
import { Drum, Play, Square } from "lucide-react";
import { resumeAudio, startMetronome, stopMetronome } from "../audio/engine";
import { useI18n } from "../i18n";

const MIN_BPM = 40;
const MAX_BPM = 200;
const DEFAULT_BPM = 80;

/**
 * One continuous metronome with a free choice of tempo. The same button starts
 * and stops it; changing the tempo while it runs restarts the pulse at the new
 * speed. Leaving the page stops it too.
 */
export function AudioToolsPanel() {
  const { t } = useI18n();
  const [bpm, setBpm] = useState(DEFAULT_BPM);
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(false);
  const bpmRef = useRef(DEFAULT_BPM);

  useEffect(() => () => {
    playingRef.current = false;
    stopMetronome();
  }, []);

  function toggle() {
    if (playingRef.current) {
      playingRef.current = false;
      setPlaying(false);
      stopMetronome();
      return;
    }
    playingRef.current = true;
    setPlaying(true);
    void resumeAudio().then(() => {
      if (playingRef.current) startMetronome(bpmRef.current);
    });
  }

  function changeTempo(next: number) {
    bpmRef.current = next;
    setBpm(next);
    if (playingRef.current) startMetronome(next);
  }

  return (
    <section className="content-section panel">
      <div className="panel__heading">
        <div><strong>{t("metronome")}</strong><span>{t("metronomeHint")}</span></div>
        <Drum aria-hidden="true" size={19} />
      </div>
      <div className="metronome-controls">
        <label className="metronome-tempo">
          <span>{t("metronomeTempo")}</span>
          <input
            type="range"
            min={MIN_BPM}
            max={MAX_BPM}
            step={1}
            value={bpm}
            aria-label={t("metronomeTempo")}
            onChange={(event) => changeTempo(Number(event.target.value))}
          />
          <output>{bpm} BPM</output>
        </label>
        <button
          className={`button ${playing ? "button--secondary" : "button--primary"}`}
          type="button"
          aria-pressed={playing}
          onClick={toggle}
        >
          {playing
            ? <Square size={16} aria-hidden="true" />
            : <Play size={16} aria-hidden="true" />}
          {playing ? t("metronomeStop") : t("metronomeStart")}
        </button>
      </div>
    </section>
  );
}
