import { describe, expect, it } from "vitest";
import workletSource from "./pitch-worklet.js?raw";

interface PitchFrameMessage {
  voiced: boolean;
  frequency: number;
  clarity: number;
  rms: number;
}

interface PitchProcessorInstance {
  process(inputs: Float32Array[][]): boolean;
}

type PitchProcessorConstructor = new () => PitchProcessorInstance;

const BLOCK_SIZE = 128;

function loadProcessor(sampleRate: number) {
  const frames: PitchFrameMessage[] = [];
  let registered: PitchProcessorConstructor | undefined;

  class StubAudioWorkletProcessor {
    port = {
      postMessage: (message: PitchFrameMessage) => {
        frames.push(message);
      },
    };
  }

  const factory = new Function(
    "AudioWorkletProcessor",
    "registerProcessor",
    "sampleRate",
    workletSource,
  ) as (
    base: new () => StubAudioWorkletProcessor,
    register: (name: string, constructor: PitchProcessorConstructor) => void,
    rate: number,
  ) => void;

  factory(StubAudioWorkletProcessor, (_name, constructor) => {
    registered = constructor;
  }, sampleRate);

  if (!registered) throw new Error("pitch-worklet did not register a processor");
  const Processor = registered;

  return (samples: Float32Array) => {
    const processor = new Processor();
    for (let offset = 0; offset + BLOCK_SIZE <= samples.length; offset += BLOCK_SIZE) {
      processor.process([[samples.subarray(offset, offset + BLOCK_SIZE)]]);
    }
    return frames;
  };
}

function renderTone(frequency: number, sampleRate: number, seconds: number, amplitude = 0.3): Float32Array {
  const length = Math.floor(sampleRate * seconds);
  const samples = new Float32Array(length);
  for (let index = 0; index < length; index += 1) {
    samples[index] = amplitude * Math.sin((2 * Math.PI * frequency * index) / sampleRate);
  }
  return samples;
}

function renderGuitarLike(fundamental: number, sampleRate: number, seconds: number): Float32Array {
  const length = Math.floor(sampleRate * seconds);
  const samples = new Float32Array(length);
  const partialGains = [1, 0.6, 0.35, 0.2, 0.12];
  for (let index = 0; index < length; index += 1) {
    const time = index / sampleRate;
    let value = 0;
    for (let order = 0; order < partialGains.length; order += 1) {
      value += partialGains[order] * Math.sin(2 * Math.PI * fundamental * (order + 1) * time);
    }
    samples[index] = value * 0.25 * Math.exp(-2 * time);
  }
  return samples;
}

function renderNoise(sampleRate: number, seconds: number): Float32Array {
  const length = Math.floor(sampleRate * seconds);
  const samples = new Float32Array(length);
  let seed = 12345;
  for (let index = 0; index < length; index += 1) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    samples[index] = (seed / 2147483648) * 2 - 1;
  }
  return samples;
}

function voicedFrames(frames: PitchFrameMessage[]): PitchFrameMessage[] {
  return frames.filter((frame) => frame.voiced);
}

function centsError(detected: number, expected: number): number {
  return Math.abs(1200 * Math.log2(detected / expected));
}

describe("pitch worklet", () => {
  it.each([82.41, 110, 196, 329.63, 440, 659.25])("detects a %f Hz tone within 5 cents", (frequency) => {
    const run = loadProcessor(48_000);
    const frames = voicedFrames(run(renderTone(frequency, 48_000, 1)));

    expect(frames.length).toBeGreaterThan(10);
    for (const frame of frames) expect(centsError(frame.frequency, frequency)).toBeLessThan(5);
  });

  it.each([44_100, 48_000])("works at a %i Hz device rate", (sampleRate) => {
    const run = loadProcessor(sampleRate);
    const frames = voicedFrames(run(renderTone(440, sampleRate, 1)));

    expect(frames.length).toBeGreaterThan(10);
    for (const frame of frames) expect(centsError(frame.frequency, 440)).toBeLessThan(5);
  });

  it("keeps the fundamental for a harmonic-rich plucked-string tone", () => {
    const run = loadProcessor(48_000);
    const frames = voicedFrames(run(renderGuitarLike(82.41, 48_000, 1)));

    expect(frames.length).toBeGreaterThan(5);
    for (const frame of frames) expect(centsError(frame.frequency, 82.41)).toBeLessThan(15);
  });

  it("does not report the octave for a tone with a strong second harmonic", () => {
    const sampleRate = 48_000;
    const fundamental = 110;
    const length = sampleRate;
    const samples = new Float32Array(length);
    for (let index = 0; index < length; index += 1) {
      const time = index / sampleRate;
      samples[index] = 0.25 * Math.sin(2 * Math.PI * fundamental * time)
        + 0.2 * Math.sin(4 * Math.PI * fundamental * time);
    }

    const run = loadProcessor(sampleRate);
    const frames = voicedFrames(run(samples));

    expect(frames.length).toBeGreaterThan(5);
    for (const frame of frames) expect(centsError(frame.frequency, fundamental)).toBeLessThan(15);
  });

  it("stays unvoiced in silence", () => {
    const run = loadProcessor(48_000);
    const silence = new Float32Array(48_000);

    expect(voicedFrames(run(silence))).toHaveLength(0);
  });

  it("rejects broadband noise", () => {
    const run = loadProcessor(48_000);
    const frames = run(renderNoise(48_000, 1));

    expect(frames.length).toBeGreaterThan(10);
    expect(voicedFrames(frames).length / frames.length).toBeLessThan(0.2);
  });
});
