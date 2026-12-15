import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { allExercises } from "../src/data/exercises";
import { buildQualityQuestions } from "../src/data/harmony";

/** Chrome only accepts a capture file through a launch flag, so it has to exist first. */
export const A2_WAV = resolve("test-results", "fake-a2.wav");
/** Round 1 of the day-1 ear exercise, generated at whatever note the seeded pool picks. */
export const TARGET_NOTE_WAV = resolve("test-results", "target-note.wav");
/** Two separate plucks followed by a long gap, for the phrase flow. */
export const PHRASE_WAV = resolve("test-results", "phrase-pattern.wav");
/** A strummed triad whose quality matches round 1 of the strum exercise. */
export const STRUM_WAV = resolve("test-results", "strum-chord.wav");
/** The same drill with the other quality, which must not be graded as correct. */
export const STRUM_MISMATCH_WAV = resolve("test-results", "strum-mismatch.wav");

function writeWav(path: string, frequency: number, seconds = 6, sampleRate = 48_000) {
  const count = Math.floor(sampleRate * seconds);
  const data = Buffer.alloc(count * 2);
  const partials = [1, 0.55, 0.35, 0.22, 0.14, 0.09];

  for (let index = 0; index < count; index += 1) {
    const time = index / sampleRate;
    let value = 0;
    for (let order = 0; order < partials.length; order += 1) {
      value += partials[order] * Math.sin(2 * Math.PI * frequency * (order + 1) * time);
    }
    value *= 0.22 * Math.exp(-time / 2.5);
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32767), index * 2);
  }

  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  writeFileSync(path, Buffer.concat([header, data]));
}

function writePluckPattern(path: string, frequency: number, segments: readonly (readonly [number, number])[], sampleRate = 48_000) {
  const chunks: Buffer[] = [];
  const partials = [1, 0.55, 0.35, 0.22, 0.14];

  for (const [tone, gap] of segments) {
    const toneCount = Math.floor(sampleRate * tone);
    const toneData = Buffer.alloc(toneCount * 2);
    for (let index = 0; index < toneCount; index += 1) {
      const time = index / sampleRate;
      let value = 0;
      for (let order = 0; order < partials.length; order += 1) {
        value += partials[order] * Math.sin(2 * Math.PI * frequency * (order + 1) * time);
      }
      value *= 0.22 * Math.exp(-time / 1.2);
      toneData.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32767), index * 2);
    }
    chunks.push(toneData, Buffer.alloc(Math.floor(sampleRate * gap) * 2));
  }

  const data = Buffer.concat(chunks);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  writeFileSync(path, Buffer.concat([header, data]));
}

/** Port of src/data/random.ts: the exercise picks its first target from this seed. */
function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function firstPick(seed: string, choices: readonly number[]): number {
  let state = hashSeed(seed) || 1;
  state += 0x6d2b79f5;
  let value = state;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  const random = ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  return choices[Math.floor(random * choices.length)];
}

/** MIDI notes of the day-1 ear pool: C4, E4, G4. */
export function dayOneEarTargetMidi(): number {
  return firstPick("day-1-ear:notes:daily", [60, 64, 67]);
}

export function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** The quality round 1 of the strum drill expects, so the fake mic can match it. */
export function strumTargetQuality(): "major" | "minor" {
  const exercise = allExercises.find((candidate) => candidate.id === "harmony-strum-major-minor");
  if (!exercise) throw new Error("Missing the strum exercise");
  return buildQualityQuestions(exercise)[0].quality === "minor" ? "minor" : "major";
}

function writeSamples(path: string, samples: Float32Array, sampleRate = 48_000) {
  const data = Buffer.alloc(samples.length * 2);
  for (let index = 0; index < samples.length; index += 1) {
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[index])) * 32767), index * 2);
  }

  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  writeFileSync(path, Buffer.concat([header, data]));
}

/** A triad with the harmonic series a plucked string would have. */
function renderTriad(midis: readonly number[], seconds: number, amplitude = 0.08): Float32Array {
  const sampleRate = 48_000;
  const length = Math.floor(sampleRate * seconds);
  const samples = new Float32Array(length);

  for (const midi of midis) {
    const fundamental = midiToFrequency(midi);
    for (let order = 1; order <= 8; order += 1) {
      const frequency = fundamental * order;
      if (frequency > sampleRate * 0.45) break;
      const gain = amplitude * Math.pow(order, -1.4);
      for (let index = 0; index < length; index += 1) {
        const time = index / sampleRate;
        samples[index] += gain * Math.exp(-1.6 * time) * Math.sin(2 * Math.PI * frequency * time + midi);
      }
    }
  }

  return samples;
}

/** Two strums with a real gap between them, so the looped capture re-attacks. */
function writeStrumPattern(path: string, quality: "major" | "minor") {
  const sampleRate = 48_000;
  const third = quality === "minor" ? 3 : 4;
  // Root, third, fifth, root, third. The fifth string must repeat the third:
  // adding the other third would make the chord genuinely ambiguous.
  const midis = [48, 48 + third, 55, 60, 60 + third];
  const strum = renderTriad(midis, 1.8);
  const gap = new Float32Array(Math.floor(sampleRate * 1.6));
  const cycles = 2;
  const samples = new Float32Array((strum.length + gap.length) * cycles);

  for (let cycle = 0; cycle < cycles; cycle += 1) {
    samples.set(strum, cycle * (strum.length + gap.length));
    samples.set(gap, cycle * (strum.length + gap.length) + strum.length);
  }

  writeSamples(path, samples, sampleRate);
}

export default function globalSetup() {
  mkdirSync(resolve("test-results"), { recursive: true });
  writeWav(A2_WAV, 110);
  writeWav(TARGET_NOTE_WAV, midiToFrequency(dayOneEarTargetMidi()));
  // Two plucks, then a long silence so the test can inspect the graded phrase.
  writePluckPattern(PHRASE_WAV, 110, [[0.4, 0.32], [0.4, 2.6]]);
  writeStrumPattern(STRUM_WAV, strumTargetQuality());
  writeStrumPattern(STRUM_MISMATCH_WAV, strumTargetQuality() === "major" ? "minor" : "major");
}
