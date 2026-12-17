import { useCallback, useEffect, useRef, useState } from "react";
import workletUrl from "../audio/pitch/pitch-worklet.js?url";
import chordWorkletUrl from "../audio/chord/chord-analysis.js?url";
import { toDetectedPitch, type DetectedPitch } from "../audio/pitchDetection";
import { ChordFrameTracker, type ChordEstimate, type ChordFrame } from "../audio/chord/chordFrames";
import type { ChordQuality } from "../types/music";
import { useI18n } from "../i18n";

export type MicrophoneState = "idle" | "requesting" | "listening" | "unsupported" | "denied" | "error";

/** What the chord detector is hearing right now, decided or not. */
export interface ChordReading {
  active: boolean;
  /** False while the window still contains the attack of the strum. */
  fresh: boolean;
  decided: boolean;
  quality: ChordQuality | null;
  rootPitchClass: number | null;
  score: number;
  margin: number;
  /** MIDI numbers of the tones it picked out. */
  notes: readonly number[];
  rms: number;
}

interface PitchFrame {
  voiced: boolean;
  frequency: number;
  clarity: number;
  rms: number;
}

export interface PitchCaptureResult {
  state: MicrophoneState;
  pitch: DetectedPitch | null;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
  stablePitch: DetectedPitch | null;
  consumeStablePitch: () => void;
  suppressDetection: (durationMs: number) => void;
  /** The quality a strum spelled, once several frames agreed on it. */
  chord: ChordEstimate | null;
  consumeChord: () => void;
  /** Live view of the detector, including frames it could not name. */
  chordReading: ChordReading | null;
  /** True while detection is muted on purpose, e.g. while a reference note plays. */
  suppressed: boolean;
}

const WORKLET_NAME = "pitch-worklet";
const CHORD_WORKLET_NAME = "chord-worklet";
/**
 * Frames a note has to stay within STABLE_CENTS of the frame that started the
 * run. Comparing against the anchor instead of the previous frame rejects
 * speech, whose pitch glides, while a steady string passes.
 */
const STABLE_FRAMES = 8;
const STABLE_CENTS = 30;
/** Frames without pitch after which the readout and stable note are cleared. */
const CLEAR_AFTER_SILENT_FRAMES = 2;
/** The frame rate is ~47 Hz; refresh the readout at ~15 Hz to spare React. */
const UI_REFRESH_MS = 66;
/** Last-resort re-arm; a new pluck or a gap normally clears this first. */
const REARM_TIMEOUT_MS = 10_000;
/** The level has to fall this far from the note's peak before a rise counts as a new pluck. */
const REARM_DROP_RATIO = 0.8;
/** A level jump this large after the drop means the string was plucked again. */
const PLUCK_RISE_RATIO = 2.5;
/** A rise this soon after a note was consumed is still that note's own attack. */
const REARM_RISE_GRACE_MS = 150;
/** Remembers that the player wants the microphone on, so it reopens on the next visit. */
const AUTO_START_KEY = "advance-guitar:microphone:v1";

function centsBetween(left: number, right: number): number {
  return Math.abs(1200 * Math.log2(left / right));
}

export function usePitchCapture(): PitchCaptureResult {
  const { t } = useI18n();
  const [state, setState] = useState<MicrophoneState>("idle");
  const [pitch, setPitch] = useState<DetectedPitch | null>(null);
  const [stablePitch, setStablePitch] = useState<DetectedPitch | null>(null);
  const [chord, setChord] = useState<ChordEstimate | null>(null);
  const [chordReading, setChordReading] = useState<ChordReading | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [suppressed, setSuppressed] = useState(false);
  const suppressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const nodeRef = useRef<AudioWorkletNode | null>(null);
  const chordNodeRef = useRef<AudioWorkletNode | null>(null);
  const chordTrackerRef = useRef<ChordFrameTracker | null>(null);
  const requestIdRef = useRef(0);
  const runningRef = useRef(false);

  const suppressedUntilRef = useRef(0);
  const silentFramesRef = useRef(0);
  const candidateRef = useRef<DetectedPitch | null>(null);
  const candidateFramesRef = useRef(0);
  const stableRef = useRef(false);
  const lastUiRef = useRef(0);
  const lastPitchRef = useRef<DetectedPitch | null>(null);
  const lastRmsRef = useRef(0);
  const rearmPendingRef = useRef(false);
  const rearmAtRef = useRef(0);
  const rearmPeakRef = useRef(0);
  const rearmDroppedRef = useRef(false);
  const lastChordUiRef = useRef(0);

  const resetTracking = useCallback(() => {
    silentFramesRef.current = 0;
    candidateRef.current = null;
    candidateFramesRef.current = 0;
    stableRef.current = false;
    lastUiRef.current = 0;
    lastPitchRef.current = null;
    lastRmsRef.current = 0;
    rearmPeakRef.current = 0;
    rearmDroppedRef.current = false;
    rearmPendingRef.current = false;
    lastChordUiRef.current = 0;
    chordTrackerRef.current?.reset();
  }, []);

  const stop = useCallback(() => {
    requestIdRef.current += 1;

    const node = nodeRef.current;
    if (node) {
      node.port.onmessage = null;
      node.port.close();
      node.disconnect();
    }
    nodeRef.current = null;

    const chordNode = chordNodeRef.current;
    if (chordNode) {
      chordNode.port.onmessage = null;
      chordNode.port.close();
      chordNode.disconnect();
    }
    chordNodeRef.current = null;

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    void contextRef.current?.close();
    contextRef.current = null;

    runningRef.current = false;

    if (suppressTimerRef.current) {
      clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = null;
    }
    setSuppressed(false);

    resetTracking();
    setState("idle");
    setPitch(null);
    setStablePitch(null);
    setChord(null);
    setChordReading(null);
  }, [resetTracking]);

  const start = useCallback(async () => {
    if (runningRef.current) return;

    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext || !("audioWorklet" in AudioContext.prototype)) {
      setState("unsupported");
      setError(t("micRequirements"));
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setState("requesting");
    setError(null);

    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
      });
      if (requestId !== requestIdRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      context = new AudioContext({ latencyHint: "interactive" });
      // A context created without a gesture can start suspended. Do not wait for
      // it here: the stream is already open and the listener below resumes the
      // audio clock on the first touch or when the browser allows it.
      if (context.state === "suspended") void context.resume();
      await context.audioWorklet.addModule(workletUrl);
      await context.audioWorklet.addModule(chordWorkletUrl);
      if (requestId !== requestIdRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        await context.close();
        return;
      }

      const handleFrame = (frame: PitchFrame) => {
        const now = performance.now();
        if (now < suppressedUntilRef.current) return;

        if (!frame.voiced) {
          silentFramesRef.current += 1;
          candidateRef.current = null;
          candidateFramesRef.current = 0;
          if (silentFramesRef.current === CLEAR_AFTER_SILENT_FRAMES) {
            stableRef.current = false;
            rearmPendingRef.current = false;
            lastPitchRef.current = null;
            lastUiRef.current = 0;
            setPitch(null);
            setStablePitch(null);
          }
          return;
        }

        silentFramesRef.current = 0;
        const detected = toDetectedPitch(frame.frequency);
        if (!detected) return;
        lastPitchRef.current = detected;

        const rms = frame.rms;

        // A note that was just used as an answer must be released, or clearly
        // played again, before it can count twice. Only a new attack or a gap
        // re-arms: the detector can briefly hop to a harmonic or subharmonic
        // while the same string rings, and that must not become a new note.
        if (rearmPendingRef.current) {
          const elapsed = now - rearmAtRef.current;
          if (elapsed >= REARM_TIMEOUT_MS) {
            rearmPendingRef.current = false;
          } else {
            if (rms > rearmPeakRef.current) rearmPeakRef.current = rms;
            if (rms < rearmPeakRef.current * REARM_DROP_RATIO) rearmDroppedRef.current = true;
            const rose = rms > lastRmsRef.current * PLUCK_RISE_RATIO;
            if (rose && (rearmDroppedRef.current || elapsed > REARM_RISE_GRACE_MS)) rearmPendingRef.current = false;
          }
        }
        lastRmsRef.current = rms;

        // The live readout must keep working while a note rings, even after it
        // was used as an answer; only the stable signal below is gated.
        if (now - lastUiRef.current >= UI_REFRESH_MS) {
          lastUiRef.current = now;
          setPitch(detected);
        }

        const candidate = candidateRef.current;
        if (!candidate || centsBetween(detected.frequency, candidate.frequency) > STABLE_CENTS) {
          candidateRef.current = detected;
          candidateFramesRef.current = 1;
          stableRef.current = false;
        } else {
          // Keep the anchor: a note that drifts away from where it started is
          // not the same steady note any more.
          candidateFramesRef.current += 1;
          if (!stableRef.current && candidateFramesRef.current >= STABLE_FRAMES) {
            if (rearmPendingRef.current) return;
            stableRef.current = true;
            setStablePitch(detected);
          }
        }
      };

      const node = new AudioWorkletNode(context, WORKLET_NAME);
      node.port.onmessage = (event: MessageEvent<PitchFrame>) => handleFrame(event.data);

      // The chord detector runs alongside the pitch detector on the same
      // stream. It is a separate node so the tuner path is unaffected.
      const chordTracker = chordTrackerRef.current ?? new ChordFrameTracker();
      chordTrackerRef.current = chordTracker;
      const chordNode = new AudioWorkletNode(context, CHORD_WORKLET_NAME);
      chordNode.port.onmessage = (event: MessageEvent<ChordFrame>) => {
        const now = performance.now();
        if (now < suppressedUntilRef.current) return;
        const frame = event.data;
        // The tracker sees every frame; the React readout is throttled like the
        // pitch readout so a running mic does not re-render the app at ~47 Hz.
        const estimate = chordTracker.push(frame);
        if (estimate) setChord(estimate);
        if (now - lastChordUiRef.current < UI_REFRESH_MS) return;
        lastChordUiRef.current = now;
        setChordReading({
          active: frame.active,
          fresh: Boolean(frame.fresh),
          decided: Boolean(frame.decided),
          quality: frame.quality ?? null,
          rootPitchClass: frame.rootPitchClass ?? null,
          score: frame.score ?? 0,
          margin: frame.margin ?? 0,
          notes: (frame.notes ?? []).map((note) => note.midi),
          rms: frame.rms,
        });
      };

      // An AudioWorkletNode is only pulled while it reaches the destination.
      // Route it through a muted gain so it keeps running without being heard.
      const silentOutput = context.createGain();
      silentOutput.gain.value = 0;

      const source = context.createMediaStreamSource(stream);
      source.connect(node);
      source.connect(chordNode);
      node.connect(silentOutput);
      chordNode.connect(silentOutput);
      silentOutput.connect(context.destination);

      streamRef.current = stream;
      contextRef.current = context;
      nodeRef.current = node;
      chordNodeRef.current = chordNode;
      runningRef.current = true;
      localStorage.setItem(AUTO_START_KEY, "on");
      resetTracking();
      setState("listening");
    } catch (caught) {
      // The stream and context are only published to refs once detection is
      // running, so release them here if setup failed half-way.
      stream?.getTracks().forEach((track) => track.stop());
      if (context && context.state !== "closed") void context.close();
      if (requestId !== requestIdRef.current) return;
      const reason = caught instanceof Error ? caught.message : "Unknown error";
      const denied = reason.toLowerCase().includes("denied") || reason.toLowerCase().includes("permission");
      setState(denied ? "denied" : "error");
      setError(denied ? t("micDenied") : t("micOpenFailed", { reason }));
    }
  }, [resetTracking, t]);

  const consumeStablePitch = useCallback(() => {
    rearmPendingRef.current = true;
    rearmAtRef.current = performance.now();
    rearmPeakRef.current = lastRmsRef.current;
    rearmDroppedRef.current = false;
    stableRef.current = false;
    candidateRef.current = null;
    candidateFramesRef.current = 0;
    setStablePitch(null);
  }, []);

  /** Called once the chord has been graded, so the next strum can be heard. */
  const consumeChord = useCallback(() => {
    chordTrackerRef.current?.consume();
    setChord(null);
  }, []);

  const suppressDetection = useCallback((durationMs: number) => {
    suppressedUntilRef.current = performance.now() + durationMs;
    nodeRef.current?.port.postMessage({ type: "reset" });
    chordNodeRef.current?.port.postMessage({ type: "reset" });
    resetTracking();
    setPitch(null);
    setStablePitch(null);
    setChord(null);
    setChordReading(null);

    setSuppressed(true);
    if (suppressTimerRef.current) clearTimeout(suppressTimerRef.current);
    suppressTimerRef.current = setTimeout(() => setSuppressed(false), durationMs);
  }, [resetTracking]);

  // Browsers may leave a fresh AudioContext suspended until a gesture. Keep the
  // stream open and resume the audio clock on the first touch instead.
  useEffect(() => {
    if (state !== "listening") return;
    const resume = () => {
      const context = contextRef.current;
      if (context?.state === "suspended") void context.resume();
    };
    resume();
    window.addEventListener("pointerdown", resume, { capture: true });
    window.addEventListener("keydown", resume, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", resume, { capture: true });
      window.removeEventListener("keydown", resume, { capture: true });
    };
  }, [state]);

  // Reopen the microphone on load when it was used before. Opening the stream
  // needs no gesture in most browsers; those that insist on one fall back to
  // the first interaction instead of making the player find a button.
  useEffect(() => {
    if (localStorage.getItem(AUTO_START_KEY) !== "on") return;

    let cancelled = false;
    const arm = () => {
      if (!cancelled) void start();
    };
    const permissions = navigator.permissions;
    if (permissions) {
      void permissions.query({ name: "microphone" })
        .then((status) => {
          if (!cancelled && status.state === "granted") void start();
        })
        .catch(() => {});
    }
    window.addEventListener("pointerdown", arm, { once: true, capture: true });
    window.addEventListener("keydown", arm, { once: true, capture: true });
    return () => {
      cancelled = true;
      window.removeEventListener("pointerdown", arm, { capture: true });
      window.removeEventListener("keydown", arm, { capture: true });
    };
  }, [start]);

  useEffect(() => stop, [stop]);

  return { state, pitch, stablePitch, chord, chordReading, error, start, stop, consumeStablePitch, consumeChord, suppressDetection, suppressed };
}
