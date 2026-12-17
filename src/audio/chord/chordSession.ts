import type { ChordQuality } from "../../types/music";

/**
 * One entry per chord the detector heard, plus the strums it could not name.
 *
 * The log lives in memory for the current page session only. Exporting it is
 * the way evidence leaves the app; nothing is restored after a reload.
 */
export interface ChordSessionEntry {
  at: string;
  kind: "heard" | "graded";
  /** null means the detector had sound but could not name the chord. */
  heard: ChordQuality | null;
  target?: ChordQuality;
  rootPitchClass: number | null;
  score: number;
  margin: number;
  notes: readonly number[];
  correct?: boolean;
}

const LIMIT = 300;

let entries: ChordSessionEntry[] = [];

export function recordChord(entry: ChordSessionEntry): void {
  entries = [...entries, entry].slice(-LIMIT);
}

export function chordSession(): readonly ChordSessionEntry[] {
  return entries;
}

export function clearChordSession(): void {
  entries = [];
}

export function chordSessionJson(): string {
  return JSON.stringify({ exportedAt: new Date().toISOString(), entries }, null, 2);
}

/** Hands the log to the browser as a download, named so it is easy to find. */
export function downloadChordSession(): void {
  const blob = new Blob([chordSessionJson()], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "chord-session.json";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoking synchronously can cancel the download before it starts in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
