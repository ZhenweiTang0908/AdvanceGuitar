import { frequencyForMidi, type Timbre } from "../types/music";

let sharedContext: AudioContext | undefined;

export function getAudioContext(): AudioContext {
  if (typeof window === "undefined" || !("AudioContext" in window)) {
    throw new Error("Web Audio API is not supported in this browser");
  }
  if (!sharedContext || sharedContext.state === "closed") {
    sharedContext = new AudioContext({ latencyHint: "interactive" });
  }
  return sharedContext;
}

export async function resumeAudio(): Promise<void> {
  const context = getAudioContext();
  if (context.state === "suspended") await context.resume();
}

function gainForTimbre(timbre: Timbre, index: number): number {
  if (timbre === "piano") return [1, 0.36, 0.16, 0.08][index] ?? 0;
  if (timbre === "guitar") return [1, 0.28, 0.1, 0.04][index] ?? 0;
  return index === 0 ? 1 : 0;
}

function oscillatorType(timbre: Timbre, index: number): OscillatorType {
  if (timbre === "piano") return index === 0 ? "sine" : "triangle";
  if (timbre === "guitar") return index === 0 ? "triangle" : "sine";
  return "sine";
}

interface PlayToneOptions {
  midi: number;
  timbre: Timbre;
  duration?: number;
  delay?: number;
  volume?: number;
}

export function playTone({ midi, timbre, duration = 0.8, delay = 0, volume = 0.22 }: PlayToneOptions): void {
  const context = getAudioContext();
  const start = context.currentTime + delay;
  const master = context.createGain();
  const attack = timbre === "guitar" ? 0.008 : 0.02;
  const sustain = timbre === "pure" ? duration * 0.82 : duration * 0.42;

  master.gain.setValueAtTime(0.0001, start);
  master.gain.exponentialRampToValueAtTime(Math.max(volume, 0.0002), start + attack);
  master.gain.exponentialRampToValueAtTime(Math.max(volume * 0.55, 0.0002), start + sustain);
  master.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  master.connect(context.destination);

  const partials = timbre === "pure" ? 1 : timbre === "piano" ? 4 : 3;
  for (let index = 0; index < partials; index += 1) {
    const oscillator = context.createOscillator();
    const partialGain = context.createGain();
    oscillator.type = oscillatorType(timbre, index);
    oscillator.frequency.setValueAtTime(frequencyForMidi(midi) * (index + 1), start);
    partialGain.gain.value = gainForTimbre(timbre, index);
    oscillator.connect(partialGain).connect(master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
  }
}

export function playChord(midis: readonly number[], timbre: Timbre = "piano", duration = 1.15, delay = 0): void {
  for (const midi of midis) playTone({ midi, timbre, duration, delay, volume: 0.08 });
}

export function playSequence(midis: readonly number[], timbre: Timbre, noteDuration = 0.6, gap = 0.08): number {
  midis.forEach((midi, index) => playTone({ midi, timbre, delay: index * (noteDuration + gap), duration: noteDuration }));
  return midis.length * (noteDuration + gap);
}

export function playTimedSequence(midis: readonly number[], timbre: Timbre, durations: readonly number[], delay = 0): number {
  let cursor = delay;
  midis.forEach((midi, index) => {
    const duration = durations[index] ?? 0.55;
    playTone({ midi, timbre, delay: cursor, duration });
    cursor += duration + 0.08;
  });
  return cursor;
}

const METRONOME_LOOKAHEAD = 0.15;
const METRONOME_SCHEDULE_MS = 40;

let metronomeTimer: number | null = null;

/** Stops the running metronome, if any. */
export function stopMetronome(): void {
  if (metronomeTimer !== null) {
    window.clearInterval(metronomeTimer);
    metronomeTimer = null;
  }
}

/**
 * Starts a continuous 4/4 metronome, replacing any metronome already running.
 * Beats are scheduled a little ahead so timer jitter does not move the pulse.
 */
export function startMetronome(bpm: number): void {
  stopMetronome();
  const context = getAudioContext();
  const interval = 60 / bpm;
  let nextBeat = context.currentTime + 0.08;
  let beat = 0;
  const schedule = () => {
    while (nextBeat < context.currentTime + METRONOME_LOOKAHEAD) {
      playTone({
        midi: beat % 4 === 0 ? 84 : 79,
        timbre: "pure",
        delay: Math.max(0, nextBeat - context.currentTime),
        duration: 0.06,
        volume: 0.1,
      });
      nextBeat += interval;
      beat += 1;
    }
  };
  schedule();
  metronomeTimer = window.setInterval(schedule, METRONOME_SCHEDULE_MS);
}

export function playFeedbackSound(type: "correct" | "incorrect" | "complete", volume = 0.2): void {
  try {
    const context = getAudioContext();
    if (context.state === "suspended") void context.resume();
    if (type === "correct") {
      playTone({ midi: 76, timbre: "piano", duration: 0.18, delay: 0, volume: volume * 0.9 });
      playTone({ midi: 79, timbre: "piano", duration: 0.35, delay: 0.09, volume });
    } else if (type === "incorrect") {
      playTone({ midi: 58, timbre: "guitar", duration: 0.22, delay: 0, volume: volume * 0.8 });
      playTone({ midi: 55, timbre: "guitar", duration: 0.3, delay: 0.08, volume: volume * 0.7 });
    } else if (type === "complete") {
      playTone({ midi: 60, timbre: "piano", duration: 0.25, delay: 0, volume });
      playTone({ midi: 64, timbre: "piano", duration: 0.25, delay: 0.12, volume });
      playTone({ midi: 67, timbre: "piano", duration: 0.25, delay: 0.24, volume });
      playTone({ midi: 72, timbre: "piano", duration: 0.6, delay: 0.36, volume: volume * 1.1 });
    }
  } catch {
    // AudioContext might be unavailable or suspended
  }
}
