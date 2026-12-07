import { frequencyForMidi } from "../types/music";
import { tuningForString } from "./fretboard";

export interface TuningString {
  /** 6 = low E, 1 = high E. */
  string: number;
  midi: number;
  frequency: number;
}

export const STANDARD_STRINGS: readonly TuningString[] = [6, 5, 4, 3, 2, 1].map((string) => {
  const midi = tuningForString(string);
  return { string, midi, frequency: frequencyForMidi(midi) };
});

export interface StringMatch {
  string: number;
  /** Cents away from the open string, folded into -600..600. */
  cents: number;
  /** True when the raw distance exceeded an octave (harmonics, not the fundamental). */
  folded: boolean;
}

export function centsBetween(frequency: number, target: number): number {
  return 1200 * Math.log2(frequency / target);
}

/** Folds any octave difference back into -600..600 cents. */
export function foldCents(cents: number): number {
  const wrapped = ((cents % 1200) + 1200) % 1200;
  return wrapped > 600 ? wrapped - 1200 : wrapped;
}

/** Cents within which two strings count as equally close after folding. */
const TIE_CENTS = 5;
/**
 * When two strings are an octave apart they are always equally close after
 * folding. Low E and high E are the only such pair in standard tuning, and the
 * ambiguous reading (E3) is what a weak low-E fundamental turns into, so the
 * lower string only loses when the higher one is closer by more than this.
 */
const OCTAVE_BIAS_CENTS = 100;

/**
 * Picks the string whose open note the detected pitch is closest to.
 *
 * Phone microphones roll off below ~100 Hz, so plucking a low E is often heard
 * as its second harmonic. Folding the octave keeps that reading usable instead
 * of reporting it as 1200 cents sharp.
 */
export function matchString(frequency: number): StringMatch | null {
  let best: StringMatch | null = null;
  let bestFolded = Number.POSITIVE_INFINITY;
  let bestRaw = Number.POSITIVE_INFINITY;

  for (const candidate of STANDARD_STRINGS) {
    const raw = centsBetween(frequency, candidate.frequency);
    const cents = foldCents(raw);
    const distance = Math.abs(cents);
    const rawDistance = Math.abs(raw);

    const closer = distance < bestFolded - TIE_CENTS;
    const winsTie = Math.abs(distance - bestFolded) <= TIE_CENTS && rawDistance < bestRaw - OCTAVE_BIAS_CENTS;

    if (closer || winsTie) {
      best = { string: candidate.string, cents, folded: rawDistance > 600 };
      bestFolded = distance;
      bestRaw = rawDistance;
    }
  }

  return best;
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) return (sorted[middle - 1] + sorted[middle]) / 2;
  return sorted[middle];
}
