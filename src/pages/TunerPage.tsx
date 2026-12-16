import { useEffect, useRef, useState } from "react";
import { Mic, Play, Square } from "lucide-react";
import { PageHeader } from "../components/PageHeader";
import { useMicrophone } from "../microphone/MicrophoneProvider";
import { playTone, resumeAudio } from "../audio/engine";
import { useI18n } from "../i18n";
import { noteNameForMidi } from "../music/fretboard";
import { STANDARD_STRINGS, centsBetween, foldCents, matchString, median } from "../music/tuning";

const SMOOTHING_FRAMES = 5;
const IN_TUNE_CENTS = 5;
/** Hold the last reading briefly so a decaying string does not flicker away. */
const HOLD_MS = 700;
const METER_CENTS = 50;

export function TunerPage() {
  const { t, language } = useI18n();
  const microphone = useMicrophone();
  const historyRef = useRef<number[]>([]);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [frequency, setFrequency] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);

  useEffect(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    if (microphone.pitch) {
      historyRef.current = [...historyRef.current, microphone.pitch.frequency].slice(-SMOOTHING_FRAMES);
      setFrequency(median(historyRef.current));
      return;
    }

    holdTimerRef.current = setTimeout(() => {
      historyRef.current = [];
      setFrequency(null);
    }, HOLD_MS);

    return () => {
      if (holdTimerRef.current) {
        clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
    };
  }, [microphone.pitch]);

  const match = frequency === null ? null : matchString(frequency);
  const activeString = pinned ?? match?.string ?? null;
  const target = activeString === null ? null : STANDARD_STRINGS.find((item) => item.string === activeString) ?? null;
  const cents = target && frequency !== null ? foldCents(centsBetween(frequency, target.frequency)) : 0;
  const wrongString = target !== null && match !== null && match.string !== target.string && Math.abs(match.cents) <= 100;
  const inTune = target !== null && frequency !== null && !wrongString && Math.abs(cents) <= IN_TUNE_CENTS;
  const needle = Math.max(-1, Math.min(1, cents / METER_CENTS)) * 50;

  async function playReference() {
    if (!target) return;
    await resumeAudio();
    microphone.suppressDetection(1600);
    playTone({ midi: target.midi, timbre: "guitar", duration: 1.4, volume: 0.28 });
  }

  let guidance = "";
  if (target && frequency !== null && !inTune) {
    guidance = wrongString
      ? t("tunerPlayString", { string: target.string })
      : cents > 0 ? t("tunerLoosen") : t("tunerTighten");
  }

  return (
    <div className="page">
      <PageHeader eyebrow={t("guitarTools")} title={t("tunerTitle")} description={t("tunerDescription")} />

      <section className={`panel tuner-panel${inTune ? " is-in-tune" : ""}`}>
        <div className="tuner-actions">
          {microphone.state === "listening" ? (
            <button className="button button--quiet" type="button" onClick={microphone.stop}>
              <Square size={16} />{t("stop")}
            </button>
          ) : (
            <button className="button button--primary" type="button" onClick={() => void microphone.start()} disabled={microphone.state === "requesting"}>
              <Mic size={16} />{t("tunerStart")}
            </button>
          )}
          {target ? (
            <button className="button button--secondary" type="button" onClick={() => void playReference()}>
              <Play size={16} />{t("tunerReference")}
            </button>
          ) : null}
        </div>

        <div className="tuner-note">
          <strong>{target ? noteNameForMidi(target.midi, language) : "—"}</strong>
          <span>
            {target
              ? t("tunerString", { string: target.string })
              : microphone.state === "listening" ? t("tunerWaiting") : t("tunerIdle")}
          </span>
        </div>

        <div className="tuner-meter" role="img" aria-label={t("tunerMeter")}>
          <span className="tuner-meter__center" />
          {target && frequency !== null ? <span className="tuner-meter__needle" style={{ left: `${50 + needle}%` }} /> : null}
        </div>

        <div className="tuner-numbers">
          <span>{frequency === null ? "— Hz" : `${frequency.toFixed(1)} Hz`}</span>
          <span>{target && frequency !== null ? `${cents > 0 ? "+" : ""}${cents.toFixed(1)} ${t("tunerCents")}` : ""}</span>
          <strong>{inTune ? t("tunerInTune") : guidance}</strong>
        </div>

        {microphone.error ? <p className="inline-feedback inline-feedback--error">{microphone.error}</p> : null}
      </section>

      <div className="tuner-strings" role="group" aria-label={t("tunerStrings")}>
        {STANDARD_STRINGS.map((item) => (
          <button
            key={item.string}
            type="button"
            className={[
              "tuner-string",
              item.string === activeString ? "is-active" : "",
              pinned === item.string ? "is-pinned" : "",
            ].filter(Boolean).join(" ")}
            aria-pressed={pinned === item.string}
            onClick={() => setPinned(pinned === item.string ? null : item.string)}
          >
            <strong>{noteNameForMidi(item.midi, language)}</strong>
            <small>{item.frequency.toFixed(1)} Hz</small>
          </button>
        ))}
      </div>
    </div>
  );
}
