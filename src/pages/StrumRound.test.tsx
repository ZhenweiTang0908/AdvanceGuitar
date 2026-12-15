import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ExercisePage } from "./ExercisePage";
import { I18nProvider } from "../i18n";
import { ProgressProvider } from "../progress/ProgressProvider";
import { STORAGE_KEY, createEmptySnapshot } from "../progress/logic";
import { allExercises } from "../data/exercises";
import { buildQualityQuestions } from "../data/harmony";

type Quality = "major" | "minor" | "diminished" | "augmented";

const { microphone } = vi.hoisted(() => ({
  microphone: {
    state: "listening" as const,
    pitch: null,
    stablePitch: null,
    chord: null as null | { quality: Quality; rootPitchClass: number; margin: number },
    error: null,
    start: vi.fn(async () => {}),
    stop: vi.fn(),
    consumeStablePitch: vi.fn(),
    // Mirrors the real hook, which clears the estimate so it cannot grade twice.
    consumeChord: vi.fn(() => { microphone.chord = null; }),
    suppressDetection: vi.fn(),
    suppressed: false,
  },
}));

vi.mock("../microphone/MicrophoneProvider", () => ({
  useMicrophone: () => microphone,
  MicrophoneProvider: ({ children }: { children: ReactNode }) => children,
}));

const strumExercise = allExercises.find((candidate) => candidate.id === "harmony-strum-major-minor");
if (!strumExercise) throw new Error("Missing the strum exercise");

function strumTree() {
  return (
    <I18nProvider>
      <ProgressProvider>
        <MemoryRouter initialEntries={["/exercise/harmony-strum-major-minor"]}>
          <Routes>
            <Route path="exercise/:id" element={<ExercisePage />} />
          </Routes>
        </MemoryRouter>
      </ProgressProvider>
    </I18nProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  const snapshot = createEmptySnapshot();
  snapshot.settings.answerMode = "microphone";
  localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  microphone.chord = null;
});

afterEach(() => vi.clearAllMocks());

describe("strum round", () => {
  it("waits for a strum before grading", () => {
    render(strumTree());

    expect(screen.getByText(/Round 1 of 8/)).toBeInTheDocument();
    expect(screen.getByText(/Waiting for a chord/)).toBeInTheDocument();
  });

  it("does not grade a chord that was detected before the round began", () => {
    const [question] = buildQualityQuestions(strumExercise);
    microphone.chord = { quality: question.quality, rootPitchClass: 0, margin: 0.3 };
    render(strumTree());

    expect(screen.getByText(/Round 1 of 8/)).toBeInTheDocument();
    expect(screen.queryByText(/Round 2 of 8/)).not.toBeInTheDocument();
  });

  it("advances when the strum matches the quality it played", () => {
    const [question] = buildQualityQuestions(strumExercise);
    const { rerender } = render(strumTree());

    microphone.chord = { quality: question.quality, rootPitchClass: 0, margin: 0.3 };
    rerender(strumTree());

    expect(screen.getByText(/Round 2 of 8/)).toBeInTheDocument();
  });

  it("keeps the round open when the strum has the other quality", () => {
    const [question] = buildQualityQuestions(strumExercise);
    const wrong = question.quality === "major" ? "minor" : "major";
    const { rerender } = render(strumTree());

    microphone.chord = { quality: wrong, rootPitchClass: 0, margin: 0.3 };
    rerender(strumTree());

    expect(screen.getByText(/That sounded like/)).toBeInTheDocument();
    expect(screen.getByText(/Round 1 of 8/)).toBeInTheDocument();
  });

  it("offers the quality buttons when the answer mode is manual", () => {
    const snapshot = createEmptySnapshot();
    snapshot.settings.answerMode = "manual";
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));

    render(strumTree());

    expect(screen.getByRole("button", { name: /Major/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Minor/ })).toBeInTheDocument();
  });
});
