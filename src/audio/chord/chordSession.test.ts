import { describe, expect, it, beforeEach } from "vitest";
import { chordSession, chordSessionJson, clearChordSession, recordChord } from "./chordSession";

const entry = {
  at: "2026-12-14T13:00:00.000Z",
  kind: "heard" as const,
  heard: "major" as const,
  rootPitchClass: 0,
  score: 0.9,
  margin: 0.3,
  notes: [48, 52, 55],
};

describe("chord session store", () => {
  beforeEach(() => {
    localStorage.clear();
    clearChordSession();
  });

  it("keeps what was heard", () => {
    recordChord(entry);
    recordChord({ ...entry, kind: "graded", target: "minor", correct: false, heard: "minor" });

    expect(chordSession()).toHaveLength(2);
    expect(chordSession()[1]).toMatchObject({ kind: "graded", target: "minor", correct: false });
  });

  it("remembers an unnamed strum as a null quality", () => {
    recordChord({ ...entry, heard: null, score: 0.6, margin: 0.02 });

    expect(chordSession()[0]?.heard).toBeNull();
  });

  it("persists so a page reload does not lose the session", () => {
    recordChord(entry);

    const raw = localStorage.getItem("advance-guitar:chord-session:v1");
    expect(JSON.parse(raw ?? "[]")).toHaveLength(1);
  });

  it("exports valid JSON", () => {
    recordChord(entry);

    const parsed = JSON.parse(chordSessionJson()) as { entries: unknown[]; exportedAt: string };
    expect(parsed.entries).toHaveLength(1);
    expect(new Date(parsed.exportedAt).getTime()).toBeGreaterThan(0);
  });

  it("clears what it kept", () => {
    recordChord(entry);
    clearChordSession();

    expect(chordSession()).toHaveLength(0);
  });
});
