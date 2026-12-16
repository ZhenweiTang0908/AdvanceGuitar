import { Drum, Music2, Play } from "lucide-react";
import { playCadence, playMetronome, playTonic, resumeAudio } from "../audio/engine";
import { useI18n } from "../i18n";

const METRONOME_BPMS = [60, 72, 84] as const;

/** Reference sounds generated in the browser: cadence, tonic chord and metronome. */
export function AudioToolsPanel() {
  const { t } = useI18n();

  return (
    <section className="content-section panel">
      <div className="panel__heading">
        <div><strong>{t("audioTools")}</strong><span>{t("audioToolsHint")}</span></div>
        <Music2 aria-hidden="true" size={19} />
      </div>
      <div className="button-row">
        <button className="button button--primary" type="button" onClick={() => { void resumeAudio().then(playCadence); }}>
          <Play size={16} />{t("playCadence")}
        </button>
        <button className="button button--secondary" type="button" onClick={() => { void resumeAudio().then(playTonic); }}>
          {t("tonicAndChord")}
        </button>
        {METRONOME_BPMS.map((bpm) => (
          <button
            className="button button--quiet"
            type="button"
            key={bpm}
            onClick={() => { void resumeAudio().then(() => playMetronome(bpm)); }}
          >
            <Drum size={16} />{bpm} BPM
          </button>
        ))}
      </div>
    </section>
  );
}
