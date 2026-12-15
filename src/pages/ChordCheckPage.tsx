import { useEffect, useRef, useState } from "react";
import { Download, Mic, Square, Trash2 } from "lucide-react";
import { PageHeader } from "../components/PageHeader";
import { useMicrophone } from "../microphone/MicrophoneProvider";
import { useI18n } from "../i18n";
import { noteNameForMidi, pitchClassName } from "../music/fretboard";
import { QUALITY_LABEL } from "../data/skillLabels";
import { clearChordSession, chordSession, downloadChordSession, recordChord } from "../audio/chord/chordSession";
import type { ChordReading } from "../hooks/usePitchCapture";

/** Sound this long without a name counts as a strum the detector missed. */
const MISSED_AFTER_MS = 700;
/**
 * A named chord stays on screen while it keeps ringing, even after the analysis
 * has stopped confirming it frame by frame. Without this the readout flickers
 * back to "no clear chord" a few hundred milliseconds into every strum.
 */
const HOLD_MS = 2500;
const SHOW_ENTRIES = 8;

/**
 * A window onto the chord detector: strum anything and watch what it makes of
 * it. This is the quickest way to find the cases that break it, because a
 * wrong note, a muted strum or noise all show up here immediately instead of
 * having to be recorded on purpose and filed into a folder.
 */
export function ChordCheckPage() {
  const { t, language } = useI18n();
  const microphone = useMicrophone();
  const [recording, setRecording] = useState(true);
  const [, setVersion] = useState(0);
  const missedSinceRef = useRef<number | null>(null);

  const reading = microphone.chordReading;
  const estimate = microphone.chord;

  // Keep the last named chord on screen while the strings ring out. The timer
  // is owned by this component rather than by the effect, because `reading`
  // changes on every frame and the effect's cleanup would cancel the hold.
  const [held, setHeld] = useState<ChordReading | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!reading?.decided) return;
    setHeld(reading);
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = setTimeout(() => {
      holdTimerRef.current = null;
      setHeld(null);
    }, HOLD_MS);
  }, [reading]);
  useEffect(() => () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
  }, []);
  const shown = reading?.decided ? reading : held;

  // One entry per strum: the tracker only hands out an estimate once several
  // settled frames agree, and it re-arms on the next attack.
  useEffect(() => {
    if (!estimate) return;
    microphone.consumeChord();
    if (!recording) return;
    recordChord({
      at: new Date().toISOString(),
      kind: "heard",
      heard: estimate.quality,
      rootPitchClass: estimate.rootPitchClass,
      score: estimate.score,
      margin: estimate.margin,
      notes: estimate.notes,
    });
    setVersion((value) => value + 1);
  }, [estimate, recording]);

  // Sound that never becomes a chord is the failure worth catching.
  useEffect(() => {
    if (!reading || !reading.active || !reading.fresh) {
      missedSinceRef.current = null;
      return;
    }
    if (reading.decided) {
      missedSinceRef.current = null;
      return;
    }

    const now = performance.now();
    missedSinceRef.current ??= now;
    if (!recording || now - missedSinceRef.current < MISSED_AFTER_MS) return;

    missedSinceRef.current = Number.POSITIVE_INFINITY;
    recordChord({
      at: new Date().toISOString(),
      kind: "heard",
      heard: null,
      rootPitchClass: null,
      score: reading.score,
      margin: reading.margin,
      notes: reading.notes,
    });
    setVersion((value) => value + 1);
  }, [reading, recording]);

  const entries = [...chordSession()].reverse().slice(0, SHOW_ENTRIES);

  function statusFor(current: ChordReading | null): string {
    if (microphone.state !== "listening") return t("chordCheckIdle");
    // The attack is already visible, the verdict is not: say so instead of
    // showing nothing for the length of the analysis window.
    if (current && current.active && !current.fresh) return t("chordCheckAnalysing");
    if (shown?.decided) return t("chordCheckHeard");
    if (!current || !current.active) return t("chordCheckWaiting");
    return t("chordCheckUndecided");
  }

  return (
    <div className="page">
      <PageHeader eyebrow={t("audioTools")} title={t("chordCheckTitle")} description={t("chordCheckDescription")} />

      <section className={`panel tuner-panel${shown?.decided ? " is-in-tune" : ""}`}>
        <div className="tuner-actions">
          {microphone.state === "listening" ? (
            <button className="button button--quiet" type="button" onClick={microphone.stop}>
              <Square size={16} />{t("stop")}
            </button>
          ) : (
            <button className="button button--primary" type="button" onClick={() => void microphone.start()} disabled={microphone.state === "requesting"}>
              <Mic size={16} />{t("chordCheckStart")}
            </button>
          )}
        </div>

        <div className="tuner-note">
          <strong>{shown?.decided && shown.quality ? t(QUALITY_LABEL[shown.quality]) : "—"}</strong>
          <span>{statusFor(reading)}</span>
        </div>

        <div className="tuner-numbers">
          <span>
            {shown && shown.rootPitchClass !== null ? pitchClassName(shown.rootPitchClass, language) : "—"}
          </span>
          <span>
            {shown && shown.notes.length > 0
              ? shown.notes.map((midi) => noteNameForMidi(midi, language)).join(" · ")
              : t("chordCheckNotes")}
          </span>
          <strong>
            {shown && shown.decided
              ? `${t("chordCheckConfidence")} ${Math.round(shown.score * 100)}%`
              : ""}
          </strong>
        </div>

        {microphone.error ? <p className="inline-feedback inline-feedback--error">{microphone.error}</p> : null}
      </section>

      <section className="content-section panel">
        <div className="panel__heading">
          <div><strong>{t("chordCheckLog")}</strong><span>{t("chordCheckLogHint", { count: chordSession().length })}</span></div>
        </div>
        <div className="button-row">
          <button className="button button--secondary" type="button" onClick={() => setRecording(!recording)} aria-pressed={recording}>
            {recording ? t("chordCheckStopRecording") : t("chordCheckStartRecording")}
          </button>
          <button className="button button--secondary" type="button" onClick={downloadChordSession} disabled={chordSession().length === 0}>
            <Download size={16} />{t("chordCheckExport")}
          </button>
          <button className="button button--quiet" type="button" onClick={() => { clearChordSession(); setVersion((value) => value + 1); }}>
            <Trash2 size={16} />{t("clear")}
          </button>
        </div>
        {entries.length === 0 ? (
          <p className="practice-instruction">{t("chordCheckEmpty")}</p>
        ) : (
          <ul className="chord-events">
            {entries.map((entry) => (
              <li key={`${entry.at}-${entry.rootPitchClass}-${entry.heard}`}>
                <time>{entry.at.slice(11, 19)}</time>
                <strong className={entry.heard ? "" : "is-missed"}>
                  {entry.heard ? t(QUALITY_LABEL[entry.heard]) : t("chordCheckMissed")}
                </strong>
                <span>{entry.heard && entry.rootPitchClass !== null ? pitchClassName(entry.rootPitchClass, language) : ""}</span>
                <span>{entry.notes.map((midi) => noteNameForMidi(midi, language)).join(" ")}</span>
                <small>{Math.round(entry.score * 100)}%</small>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
