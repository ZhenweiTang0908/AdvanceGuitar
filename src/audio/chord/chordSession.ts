import type { ChordQuality } from "../../types/music";

/**
 * One entry per chord the detector heard, plus the strums it could not name.
 *
 * The point of this store is that testing inside the app does not throw the
 * evidence away: export it and the same kind of matrix the offline script
 * prints can be rebuilt from real sessions, including the failures nobody would
 * have recorded deliberately.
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

const STORAGE_KEY = "advance-guitar:chord-session:v1";
const LIMIT = 300;

let entries: ChordSessionEntry[] = load();

function load(): ChordSessionEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as ChordSessionEntry[]).slice(-LIMIT) : [];
  } catch {
    return [];
  }
}

function persist(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // A blocked store still keeps the session in memory.
  }
}

export function recordChord(entry: ChordSessionEntry): void {
  entries = [...entries, entry].slice(-LIMIT);
  persist();
}

export function chordSession(): readonly ChordSessionEntry[] {
  return entries;
}

export function clearChordSession(): void {
  entries = [];
  persist();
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
