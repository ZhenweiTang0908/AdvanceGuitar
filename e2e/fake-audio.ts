import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

/** Chrome only accepts a capture file through a launch flag, so it has to exist first. */
export const A2_WAV = resolve("test-results", "fake-a2.wav");
/** Round 1 of the day-1 ear exercise, generated at whatever note the seeded pool picks. */
export const TARGET_NOTE_WAV = resolve("test-results", "target-note.wav");
/** Two separate plucks followed by a long gap, for the phrase flow. */
export const PHRASE_WAV = resolve("test-results", "phrase-pattern.wav");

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

export default function globalSetup() {
  mkdirSync(resolve("test-results"), { recursive: true });
  writeWav(A2_WAV, 110);
  writeWav(TARGET_NOTE_WAV, midiToFrequency(dayOneEarTargetMidi()));
  // Two plucks, then a long silence so the test can inspect the graded phrase.
  writePluckPattern(PHRASE_WAV, 110, [[0.4, 0.32], [0.4, 2.6]]);
}
