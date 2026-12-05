export interface DetectedPitch {
  frequency: number;
  midi: number;
  cents: number;
}

/** Turns a detected frequency into the MIDI note plus the deviation from it. */
export function toDetectedPitch(frequency: number): DetectedPitch | null {
  if (!Number.isFinite(frequency) || frequency <= 0) return null;
  const midiFloat = 69 + 12 * Math.log2(frequency / 440);
  const midi = Math.round(midiFloat);
  const cents = Math.round((midiFloat - midi) * 100);
  return { frequency, midi, cents };
}

export function isWithinTolerance(pitch: DetectedPitch, expectedMidi: number, toleranceCents = 40): boolean {
  return pitch.midi === expectedMidi && Math.abs(pitch.cents) <= toleranceCents;
}
