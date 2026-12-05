import { useCallback, useEffect, useRef, useState } from "react";
import workletUrl from "../audio/pitch/pitch-worklet.js?url";
import { toDetectedPitch, type DetectedPitch } from "../audio/pitchDetection";
import { useI18n } from "../i18n";

export type MicrophoneState = "idle" | "requesting" | "listening" | "unsupported" | "denied" | "error";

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
}

const WORKLET_NAME = "pitch-worklet";
/** Consecutive frames within STABLE_CENTS of each other before a note counts. */
const STABLE_FRAMES = 3;
const STABLE_CENTS = 60;
/** Frames without pitch after which the readout and stable note are cleared. */
const CLEAR_AFTER_SILENT_FRAMES = 2;
/** The frame rate is ~47 Hz; refresh the readout at ~15 Hz to spare React. */
const UI_REFRESH_MS = 66;
/** A held note is allowed to re-trigger after this long, even without a gap. */
const REARM_TIMEOUT_MS = 1200;

function centsBetween(left: number, right: number): number {
  return Math.abs(1200 * Math.log2(left / right));
}

export function usePitchCapture(): PitchCaptureResult {
  const { t } = useI18n();
  const [state, setState] = useState<MicrophoneState>("idle");
  const [pitch, setPitch] = useState<DetectedPitch | null>(null);
  const [stablePitch, setStablePitch] = useState<DetectedPitch | null>(null);
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const nodeRef = useRef<AudioWorkletNode | null>(null);
  const requestIdRef = useRef(0);

  const suppressedUntilRef = useRef(0);
  const silentFramesRef = useRef(0);
  const candidateRef = useRef<DetectedPitch | null>(null);
  const candidateFramesRef = useRef(0);
  const stableRef = useRef(false);
  const lastUiRef = useRef(0);
  const lastPitchRef = useRef<DetectedPitch | null>(null);
  const rearmPendingRef = useRef(false);
  const rearmAtRef = useRef(0);
  const rearmPitchRef = useRef<DetectedPitch | null>(null);

  const resetTracking = useCallback(() => {
    silentFramesRef.current = 0;
    candidateRef.current = null;
    candidateFramesRef.current = 0;
    stableRef.current = false;
    lastUiRef.current = 0;
    lastPitchRef.current = null;
    rearmPendingRef.current = false;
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

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    void contextRef.current?.close();
    contextRef.current = null;

    resetTracking();
    setState("idle");
    setPitch(null);
    setStablePitch(null);
  }, [resetTracking]);

  const start = useCallback(async () => {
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
      await context.resume();
      await context.audioWorklet.addModule(workletUrl);
      if (requestId !== requestIdRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        await context.close();
        return;
      }
      if (context.state === "suspended") await context.resume();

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

        // A note that was just used as an answer must be released (or changed)
        // before it can count again, otherwise holding one string fills a whole
        // repeated-note phrase.
        if (rearmPendingRef.current) {
          const reference = rearmPitchRef.current;
          const changed = !reference || centsBetween(detected.frequency, reference.frequency) > STABLE_CENTS;
          if (!changed && now - rearmAtRef.current < REARM_TIMEOUT_MS) return;
          rearmPendingRef.current = false;
        }

        const candidate = candidateRef.current;
        if (!candidate || centsBetween(detected.frequency, candidate.frequency) > STABLE_CENTS) {
          candidateRef.current = detected;
          candidateFramesRef.current = 1;
          stableRef.current = false;
        } else {
          candidateRef.current = detected;
          candidateFramesRef.current += 1;
          if (!stableRef.current && candidateFramesRef.current >= STABLE_FRAMES) {
            stableRef.current = true;
            setStablePitch(detected);
          }
        }

        if (now - lastUiRef.current >= UI_REFRESH_MS) {
          lastUiRef.current = now;
          setPitch(detected);
        }
      };

      const node = new AudioWorkletNode(context, WORKLET_NAME);
      node.port.onmessage = (event: MessageEvent<PitchFrame>) => handleFrame(event.data);

      // An AudioWorkletNode is only pulled while it reaches the destination.
      // Route it through a muted gain so it keeps running without being heard.
      const silentOutput = context.createGain();
      silentOutput.gain.value = 0;

      const source = context.createMediaStreamSource(stream);
      source.connect(node);
      node.connect(silentOutput);
      silentOutput.connect(context.destination);

      streamRef.current = stream;
      contextRef.current = context;
      nodeRef.current = node;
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
    rearmPitchRef.current = candidateRef.current ?? lastPitchRef.current;
    stableRef.current = false;
    candidateRef.current = null;
    candidateFramesRef.current = 0;
    setStablePitch(null);
  }, []);

  const suppressDetection = useCallback((durationMs: number) => {
    suppressedUntilRef.current = performance.now() + durationMs;
    nodeRef.current?.port.postMessage({ type: "reset" });
    resetTracking();
    setPitch(null);
    setStablePitch(null);
  }, [resetTracking]);

  useEffect(() => stop, [stop]);

  return { state, pitch, stablePitch, error, start, stop, consumeStablePitch, suppressDetection };
}
