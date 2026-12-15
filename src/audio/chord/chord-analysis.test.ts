import { describe, expect, it } from "vitest";
import analysisSource from "./chord-analysis.js?raw";

interface AnalysisNote {
  midi: number;
  strength: number;
}

interface AnalysisFrame {
  active: boolean;
  rms: number;
  decided?: boolean;
  quality?: string | null;
  rootPitchClass?: number | null;
  score?: number;
  margin?: number;
  notes?: AnalysisNote[];
}

interface ChordAnalysisModule {
  analyzeSamples(samples: Float32Array, sampleRate: number, options?: { energyGate?: number }): AnalysisFrame[];
  createAnalyzer(sampleRate: number, options?: { energyGate?: number }): { push(sample: number): AnalysisFrame | null };
  findOnsets(samples: Float32Array, sampleRate: number): number[];
  syntheticChord(midis: readonly number[], sampleRate: number, seconds: number, options?: Record<string, unknown>): Float32Array;
  DECIDE_MIN_SCORE: number;
  DECIDE_MIN_MARGIN: number;
}

const analysis = new Function(`${analysisSource}; return ChordAnalysis;`)() as ChordAnalysisModule;
const SAMPLE_RATE = 48_000;

/** Voids of common shapes, low string first. */
const C_MAJOR = [48, 52, 55, 60, 64];
const A_MINOR = [45, 52, 57, 60, 64];
const B_DIMINISHED = [47, 53, 59, 62];
const C_AUGMENTED = [48, 52, 56, 60];

function run(midis: readonly number[], options: Record<string, unknown> = {}) {
  const samples = analysis.syntheticChord(midis, SAMPLE_RATE, 2.2, options);
  return analysis.analyzeSamples(samples, SAMPLE_RATE).filter((frame) => frame.active);
}

function votedQuality(frames: readonly AnalysisFrame[]): string {
  const votes = new Map<string, number>();
  for (const frame of frames) {
    if (!frame.decided || !frame.quality) continue;
    votes.set(frame.quality, (votes.get(frame.quality) ?? 0) + 1);
  }
  let winner = "ABSTAIN";
  let best = 0;
  let tied = false;
  for (const [quality, count] of votes) {
    if (count > best) {
      winner = quality;
      best = count;
      tied = false;
    } else if (count === best) {
      tied = true;
    }
  }
  return tied ? "ABSTAIN" : winner;
}

describe("chord analysis", () => {
  it.each([
    ["major", C_MAJOR],
    ["minor", A_MINOR],
    ["diminished", B_DIMINISHED],
    ["augmented", C_AUGMENTED],
  ])("names a %s triad", (expected, midis) => {
    expect(votedQuality(run(midis))).toBe(expected);
  });

  it("finds every string of the voicing", () => {
    const [frame] = run(C_MAJOR);
    const detected = (frame.notes ?? []).map((note) => note.midi).sort((left, right) => left - right);

    expect(detected).toEqual(C_MAJOR);
  });

  it("does not turn a single low E into an E major chord", () => {
    // The fifth partial of E2 lands on G#, which is exactly the major third.
    const frames = run([40], { decay: 1 });
    const pitchClasses = (frames[0]?.notes ?? []).map((note) => note.midi % 12);

    expect(pitchClasses).not.toContain(8);
    expect(votedQuality(frames)).toBe("ABSTAIN");
  });

  it("abstains without a third, because a power chord has no quality", () => {
    expect(votedQuality(run([40, 47]))).toBe("ABSTAIN");
  });

  it("does not mistake a minor triad for a major one", () => {
    const frames = run(A_MINOR);
    const decided = frames.filter((frame) => frame.decided);

    expect(decided.length).toBeGreaterThan(0);
    for (const frame of decided) expect(frame.quality).not.toBe("major");
  });

  it("keeps its margin above the threshold it decides on", () => {
    for (const frame of run(C_MAJOR)) {
      expect(frame.score).toBeGreaterThanOrEqual(analysis.DECIDE_MIN_SCORE);
      expect(frame.margin).toBeGreaterThanOrEqual(analysis.DECIDE_MIN_MARGIN);
    }
  });

  it("stays inactive in silence", () => {
    const silence = new Float32Array(SAMPLE_RATE * 2);
    const frames = analysis.analyzeSamples(silence, SAMPLE_RATE);

    expect(frames.length).toBeGreaterThan(0);
    expect(frames.every((frame) => !frame.active)).toBe(true);
  });
});

/** Places one synthetic strum per event time in a single buffer. */
function withStrums(times: readonly number[], midis: readonly number[], seconds: number): Float32Array {
  const samples = new Float32Array(Math.floor(SAMPLE_RATE * seconds));
  for (const at of times) {
    const strum = analysis.syntheticChord(midis, SAMPLE_RATE, 2.5);
    const offset = Math.floor(at * SAMPLE_RATE);
    for (let index = 0; index < strum.length && offset + index < samples.length; index += 1) {
      samples[offset + index] += strum[index];
    }
  }
  return samples;
}

describe("onset detection", () => {
  it("counts one strum once", () => {
    expect(analysis.findOnsets(withStrums([1], C_MAJOR, 4), SAMPLE_RATE)).toHaveLength(1);
  });

  it("counts each strum of a repeated chord", () => {
    const onsets = analysis.findOnsets(withStrums([1, 4], C_MAJOR, 7), SAMPLE_RATE);

    expect(onsets).toHaveLength(2);
    expect(onsets[1] - onsets[0]).toBeGreaterThan(2);
  });

  it("counts separate plucks, not the ring-out between them", () => {
    const times = [0.5, 1.7, 2.9, 4.1, 5.3, 6.5];
    const onsets = analysis.findOnsets(withStrums(times, [45], 9), SAMPLE_RATE);

    expect(onsets).toHaveLength(times.length);
  });

  it("does not hear the beating of detuned strings as new strums", () => {
    // Two strings about 30 cents apart cancel and return about twice a second.
    // A peak-picking envelope reads every return as an attack.
    const total = Math.floor(SAMPLE_RATE * 4);
    const samples = new Float32Array(total);
    const start = Math.floor(SAMPLE_RATE * 0.6);
    for (let index = 0; start + index < total; index += 1) {
      const time = index / SAMPLE_RATE;
      const decay = Math.exp(-1.1 * time);
      samples[start + index] = 0.12 * decay
        * (Math.sin(2 * Math.PI * 110 * time) + Math.sin(2 * Math.PI * 112 * time));
    }

    expect(analysis.findOnsets(samples, SAMPLE_RATE)).toHaveLength(1);
  });

  it("finds no attack in silence", () => {
    expect(analysis.findOnsets(new Float32Array(SAMPLE_RATE * 2), SAMPLE_RATE)).toHaveLength(0);
  });
});

/** Loads the file the way an AudioWorkletGlobalScope would, keeping its frames. */
function loadProcessor() {
  const frames: AnalysisFrame[] = [];
  let registered: (new () => { process(inputs: Float32Array[][]): boolean }) | undefined;

  class StubAudioWorkletProcessor {
    port = { postMessage: (message: AnalysisFrame) => frames.push(message), close: () => {} };
  }

  const factory = new Function(
    "AudioWorkletProcessor",
    "registerProcessor",
    "sampleRate",
    `${analysisSource}; return ChordAnalysis;`,
  ) as (
    base: new () => StubAudioWorkletProcessor,
    register: (name: string, constructor: new () => { process(inputs: Float32Array[][]): boolean }) => void,
    rate: number,
  ) => void;

  factory(StubAudioWorkletProcessor, (_name, constructor) => { registered = constructor; }, SAMPLE_RATE);
  if (!registered) throw new Error("chord analysis did not register a processor");
  return { frames, Processor: registered };
}

/** Places one synthetic note per event time in a single buffer. */
function withNotes(notes: readonly { at: number; midi: number }[], seconds: number): Float32Array {
  const samples = new Float32Array(Math.floor(SAMPLE_RATE * seconds));
  for (const note of notes) {
    const tone = analysis.syntheticChord([note.midi], SAMPLE_RATE, 2);
    const offset = Math.floor(note.at * SAMPLE_RATE);
    for (let index = 0; index < tone.length && offset + index < samples.length; index += 1) {
      samples[offset + index] += tone[index];
    }
  }
  return samples;
}

function whiteNoise(seconds: number, level: number): Float32Array {
  const samples = new Float32Array(Math.floor(SAMPLE_RATE * seconds));
  let seed = 12345;
  for (let index = 0; index < samples.length; index += 1) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    samples[index] = ((seed / 2147483648) * 2 - 1) * level;
  }
  return samples;
}

function voted(frames: readonly AnalysisFrame[]): string {
  const decided = frames.filter((frame) => frame.active && frame.decided);
  return decided.length > 0 && decided.every((frame) => frame.quality === decided[0]?.quality)
    ? decided[0]?.quality ?? "ABSTAIN"
    : "ABSTAIN";
}

describe("what the drill has to tolerate", () => {
  it("names a chord played one note at a time", () => {
    // Arpeggio: the analysis window is long enough to hold the whole triad.
    const arpeggio = withNotes([
      { at: 0.5, midi: 48 },
      { at: 0.75, midi: 52 },
      { at: 1.0, midi: 55 },
      { at: 1.25, midi: 60 },
    ], 4);

    expect(voted(analysis.analyzeSamples(arpeggio, SAMPLE_RATE))).toBe("major");
  });

  it("names a chord that was struck and damped straight away", () => {
    const muted = analysis.syntheticChord([48, 52, 55, 60, 64], SAMPLE_RATE, 3, { amplitude: 0.3 });
    for (let index = 0; index < muted.length; index += 1) {
      const time = (index / SAMPLE_RATE) - 0.5;
      if (time > 0) muted[index] *= Math.exp(-7 * time);
    }

    expect(voted(analysis.analyzeSamples(muted, SAMPLE_RATE))).toBe("major");
  });

  it("keeps naming the chord when the room is noisy", () => {
    const strum = analysis.syntheticChord([48, 52, 55, 60, 64], SAMPLE_RATE, 3, { amplitude: 0.15 });
    const noise = whiteNoise(3, 0.05);
    for (let index = 0; index < strum.length; index += 1) strum[index] += noise[index];

    expect(voted(analysis.analyzeSamples(strum, SAMPLE_RATE))).toBe("major");
  });

  it("never names noise, however loud", () => {
    for (const level of [0.05, 0.2]) {
      const frames = analysis.analyzeSamples(whiteNoise(3, level), SAMPLE_RATE);

      expect(frames.filter((frame) => frame.decided)).toHaveLength(0);
    }
  });
});

describe("worklet form", () => {  it("streams exactly the frames the offline runner produces", () => {
    const samples = analysis.syntheticChord(C_MAJOR, SAMPLE_RATE, 1.5);
    const offline = analysis.analyzeSamples(samples, SAMPLE_RATE);

    const analyzer = analysis.createAnalyzer(SAMPLE_RATE);
    const streamed: AnalysisFrame[] = [];
    for (const sample of samples) {
      const frame = analyzer.push(sample);
      if (frame) streamed.push(frame);
    }

    expect(streamed).toEqual(offline);
  });

  it("names a chord fed to it in 128-sample blocks", () => {
    const { frames, Processor } = loadProcessor();
    const processor = new Processor();
    const samples = analysis.syntheticChord(C_MAJOR, SAMPLE_RATE, 2);

    for (let offset = 0; offset + 128 <= samples.length; offset += 128) {
      processor.process([[samples.subarray(offset, offset + 128)]]);
    }

    const decided = frames.filter((frame) => frame.decided);
    expect(decided.length).toBeGreaterThan(0);
    expect(decided.every((frame) => frame.quality === "major")).toBe(true);
  });
});
