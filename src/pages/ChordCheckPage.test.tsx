import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { ChordCheckPage } from "./ChordCheckPage";
import { I18nProvider } from "../i18n";
import { clearChordSession, chordSession } from "../audio/chord/chordSession";

const { microphone } = vi.hoisted(() => ({
  microphone: {
    state: "listening" as const,
    pitch: null,
    stablePitch: null,
    chordReading: null as null | {
      active: boolean;
      fresh: boolean;
      decided: boolean;
      quality: "major" | "minor" | "diminished" | "augmented" | null;
      rootPitchClass: number | null;
      score: number;
      margin: number;
      notes: readonly number[];
      rms: number;
    },
    chord: null as null | { quality: "major" | "minor" | "diminished" | "augmented"; rootPitchClass: number; margin: number; score: number; notes: readonly number[] },
    error: null,
    start: vi.fn(async () => {}),
    stop: vi.fn(),
    consumeStablePitch: vi.fn(),
    consumeChord: vi.fn(),
    suppressDetection: vi.fn(),
    suppressed: false,
  },
}));

vi.mock("../microphone/MicrophoneProvider", () => ({
  useMicrophone: () => microphone,
}));

function page() {
  return (
    <I18nProvider>
      <MemoryRouter>
        <ChordCheckPage />
      </MemoryRouter>
    </I18nProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  clearChordSession();
  microphone.chordReading = null;
  microphone.chord = null;
});

describe("chord check page", () => {
  it("asks for a strum while the microphone is open but silent", () => {
    microphone.chordReading = {
      active: false, fresh: true, decided: false, quality: null, rootPitchClass: null,
      score: 0, margin: 0, notes: [], rms: 0,
    };
    const { container } = render(page());

    expect(screen.getByText("Strum a chord")).toBeInTheDocument();
    expect(container.querySelector(".tuner-note strong")).toHaveTextContent("—");
  });

  it("shows the quality and the tones it picked out", () => {
    microphone.chordReading = {
      active: true, fresh: true, decided: true, quality: "major", rootPitchClass: 0,
      score: 0.94, margin: 0.25, notes: [48, 52, 55], rms: 0.05,
    };
    const { container } = render(page());

    expect(container.querySelector(".tuner-note strong")).toHaveTextContent("Major");
    expect(container.querySelector(".tuner-numbers")).toHaveTextContent("C3 · E3 · G3");
    expect(container.querySelector(".tuner-numbers")).toHaveTextContent("94%");
  });

  it("clears a held chord after the strings ring out", () => {
    vi.useFakeTimers();
    try {
      microphone.chordReading = {
        active: true, fresh: true, decided: true, quality: "major", rootPitchClass: 0,
        score: 0.9, margin: 0.2, notes: [48, 52, 55], rms: 0.05,
      };
      const { container, rerender } = render(page());
      expect(container.querySelector(".tuner-note strong")).toHaveTextContent("Major");

      microphone.chordReading = {
        active: false, fresh: true, decided: false, quality: null, rootPitchClass: null,
        score: 0, margin: 0, notes: [], rms: 0,
      };
      rerender(page());
      expect(container.querySelector(".tuner-note strong")).toHaveTextContent("Major");

      act(() => { vi.advanceTimersByTime(2600); });
      expect(container.querySelector(".tuner-note strong")).toHaveTextContent("—");
    } finally {
      vi.useRealTimers();
    }
  });

  it("logs one entry per strum", () => {
    const reading = {
      active: true, fresh: true, decided: true, quality: "minor" as const, rootPitchClass: 9,
      score: 0.91, margin: 0.2, notes: [45, 48, 52], rms: 0.05,
    };
    microphone.chordReading = reading;
    const { rerender } = render(page());

    microphone.chord = { quality: "minor", rootPitchClass: 9, margin: 0.2, score: 0.91, notes: [45, 48, 52] };
    rerender(page());

    expect(chordSession()).toHaveLength(1);
    expect(chordSession()[0]).toMatchObject({ heard: "minor", rootPitchClass: 9 });
    expect(screen.queryByText("not named")).not.toBeInTheDocument();
  });

  it("logs a strum it could not name", async () => {
    microphone.chordReading = {
      active: true, fresh: true, decided: false, quality: null, rootPitchClass: null,
      score: 0.51, margin: 0.01, notes: [58, 61], rms: 0.04,
    };
    const { rerender } = render(page());

    // The miss is only recorded once the sound has lasted long enough, which is
    // measured from the reading's first frame, so let time pass and rerun.
    await new Promise((resolve) => setTimeout(resolve, 750));
    microphone.chordReading = { ...microphone.chordReading, score: 0.5 };
    rerender(page());

    expect(chordSession().map((entry) => entry.heard)).toEqual([null]);
  });
});
