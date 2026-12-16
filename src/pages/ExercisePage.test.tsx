import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ExercisePage } from "./ExercisePage";
import { I18nProvider } from "../i18n";
import { ProgressProvider } from "../progress/ProgressProvider";
import { MicrophoneProvider } from "../microphone/MicrophoneProvider";
import { allExercises } from "../data/exercises";
import { buildArpeggioQuestions, buildQualityQuestions } from "../data/harmony";
import { pitchClassName } from "../music/fretboard";

function exerciseById(id: string) {
  const found = allExercises.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`Missing exercise ${id}`);
  return found;
}

const qualityExercise = exerciseById("harmony-quality-major-minor");
const arpeggioExercise = exerciseById("harmony-arpeggio-triads");

function renderExercise(path = "/exercise/day-1-fretboard?day=1") {
  return render(
    <I18nProvider>
      <ProgressProvider>
        <MicrophoneProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="exercise/:id" element={<ExercisePage />} />
            </Routes>
          </MemoryRouter>
        </MicrophoneProvider>
      </ProgressProvider>
    </I18nProvider>,
  );
}

/** Clicks the fretboard cell that the current prompt asks for. */
function answerFretboardRound() {
  const prompt = screen.getByRole("heading", { level: 2 }).textContent ?? "";
  const parsed = /Find ([A-H]#?\d+) on string (\d)/.exec(prompt);
  if (!parsed) throw new Error(`Unexpected fretboard prompt: ${prompt}`);
  const [, note, stringNumber] = parsed;

  const cell = screen.getAllByRole("button").find((element) => {
    const label = element.getAttribute("aria-label") ?? "";
    return label.startsWith(`String ${stringNumber},`) && label.endsWith(`: ${note}`);
  });
  if (!cell) throw new Error(`No fretboard cell for ${note} on string ${stringNumber}`);
  fireEvent.click(cell);
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("ExercisePage", () => {
  it("plays the target note automatically when a round starts", async () => {
    const oscillators: string[] = [];
    class FakeNode {
      connect() { return this; }
    }
    class FakeGain extends FakeNode {
      gain = { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} };
    }
    class FakeOscillator extends FakeNode {
      type = "sine";
      frequency = { setValueAtTime: () => {} };
      start = () => { oscillators.push(this.type); };
      stop = () => {};
    }
    class FakeAudioContext {
      currentTime = 0;
      state = "running";
      destination = new FakeNode();
      createGain() { return new FakeGain(); }
      createOscillator() { return new FakeOscillator(); }
      resume() { return Promise.resolve(); }
    }
    vi.stubGlobal("AudioContext", FakeAudioContext);

    renderExercise("/exercise/day-1-ear?day=1");

    await waitFor(() => expect(oscillators.length).toBeGreaterThan(0));
  });

  it("renders keycap badges on audio buttons and options", () => {
    const { container } = renderExercise("/exercise/day-1-ear?day=1");
    expect(screen.getByText("Play target note")).toBeInTheDocument();
    expect(screen.getByText("R")).toBeInTheDocument();
    expect(container.querySelectorAll(".keycap-badge").length).toBeGreaterThanOrEqual(2);
  });

  it("supports keyboard response using number keys", () => {
    renderExercise("/exercise/day-1-ear?day=1");
    fireEvent.keyDown(window, { key: "1" });
    expect(screen.getAllByText(/Tried \d+ times/).length).toBeGreaterThan(0);
  });

  it("answers a fretboard round by tapping the neck", () => {
    renderExercise();
    expect(screen.getByText(/Round 1 of 8/)).toBeInTheDocument();

    answerFretboardRound();

    expect(screen.getByText(/Round 2 of 8/)).toBeInTheDocument();
  });

  it("marks a wrong tap and keeps the round open", () => {
    renderExercise();
    const prompt = screen.getByRole("heading", { level: 2 }).textContent ?? "";
    const parsed = /Find ([A-H]#?\d+) on string (\d)/.exec(prompt);
    const [, note, stringNumber] = parsed!;

    const wrongCell = screen.getAllByRole("button").find((element) => {
      const label = element.getAttribute("aria-label") ?? "";
      return label.startsWith(`String ${stringNumber},`) && !label.endsWith(`: ${note}`);
    });
    if (!wrongCell) throw new Error("Expected a wrong cell to tap");
    fireEvent.click(wrongCell);

    expect(screen.getByText(/That is .*Keep looking/)).toBeInTheDocument();
    expect(screen.getByText(/Round 1 of 8/)).toBeInTheDocument();
  });

  it("resumes the round after leaving and offers the next exercise when finished", () => {
    const first = renderExercise();
    answerFretboardRound();
    answerFretboardRound();
    expect(screen.getByText(/Round 3 of 8/)).toBeInTheDocument();
    first.unmount();

    renderExercise();
    expect(screen.getByText(/Round 3 of 8/)).toBeInTheDocument();
    for (let index = 0; index < 6; index += 1) answerFretboardRound();
    expect(screen.getByRole("link", { name: /Next exercise/ })).toHaveAttribute("href", "/exercise/day-1-ear?day=1");
  });

  it("returns to the practice library when opened from the library", () => {
    renderExercise("/exercise/day-1-fretboard?from=library");

    expect(screen.getByRole("link", { name: /Back/ })).toHaveAttribute("href", "/library");
  });

  it("finishes a library exercise back into the practice library", () => {
    renderExercise("/exercise/day-1-fretboard?from=library");
    for (let index = 0; index < 8; index += 1) answerFretboardRound();

    const link = screen.getByRole("link", { name: /Back to Practice library/ });
    expect(link).toHaveAttribute("href", "/library");
    expect(screen.queryByRole("link", { name: /Next exercise/ })).not.toBeInTheDocument();
  });
});

describe("harmony drills", () => {
  it("advances the quality round when the named quality is right", () => {
    const [question] = buildQualityQuestions(qualityExercise);
    renderExercise("/exercise/harmony-quality-major-minor");
    expect(screen.getByText(/Round 1 of 8/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: new RegExp(question.quality === "major" ? "Major" : "Minor") }));

    expect(screen.getByText(/Round 2 of 8/)).toBeInTheDocument();
  });

  it("keeps the quality round open after a wrong quality", () => {
    const [question] = buildQualityQuestions(qualityExercise);
    renderExercise("/exercise/harmony-quality-major-minor");

    fireEvent.click(screen.getByRole("button", { name: new RegExp(question.quality === "major" ? "Minor" : "Major") }));

    expect(screen.getByText(/is not it/)).toBeInTheDocument();
    expect(screen.getByText(/Round 1 of 8/)).toBeInTheDocument();
  });

  it("grades a chord-tone arpeggio entered by hand", () => {
    const [question] = buildArpeggioQuestions(arpeggioExercise);
    renderExercise("/exercise/harmony-arpeggio-triads");
    expect(screen.getByText(/Round 1 of 6/)).toBeInTheDocument();

    for (const pitchClass of question.targetPitchClasses) {
      fireEvent.click(screen.getByRole("button", { name: pitchClassName(pitchClass) }));
    }

    expect(screen.getByText(/Round 2 of 6/)).toBeInTheDocument();
  });

  it("names the tone the chord needs when a chord tone is wrong", () => {
    const [question] = buildArpeggioQuestions(arpeggioExercise);
    const [root, third, fifth] = question.targetPitchClasses;
    renderExercise("/exercise/harmony-arpeggio-triads");

    for (const pitchClass of [(root + 1) % 12, third, fifth]) {
      fireEvent.click(screen.getByRole("button", { name: pitchClassName(pitchClass) }));
    }

    expect(screen.getByText(/the chord needs/)).toBeInTheDocument();
    expect(screen.getByText(/Round 1 of 6/)).toBeInTheDocument();
  });
});
