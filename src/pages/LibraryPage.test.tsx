import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { LibraryPage } from "./LibraryPage";
import { I18nProvider } from "../i18n";
import { ProgressProvider } from "../progress/ProgressProvider";

function renderLibrary() {
  return render(
    <I18nProvider>
      <ProgressProvider>
        <MemoryRouter>
          <LibraryPage />
        </MemoryRouter>
      </ProgressProvider>
    </I18nProvider>,
  );
}

function cardCount(container: HTMLElement): number {
  return container.querySelectorAll(".exercise-card").length;
}

beforeEach(() => localStorage.clear());

describe("LibraryPage", () => {
  it("lists the fretboard drills taken from the guide", () => {
    renderLibrary();

    expect(screen.getByText("Outer strings: the same note name")).toBeInTheDocument();
    expect(screen.getByText("Octave at fret 12")).toBeInTheDocument();
    expect(screen.getByText("Octave shapes without the B string")).toBeInTheDocument();
    expect(screen.getByText("Octave shapes across the B string")).toBeInTheDocument();
    expect(screen.getByText("Octave shapes: both directions")).toBeInTheDocument();
    expect(screen.getByText("All rules: mixed review")).toBeInTheDocument();
  });

  it("filters phrases by how many notes the answer has to fill", () => {
    const { container } = renderLibrary();
    const skillGroup = screen.getByRole("group", { name: "Filter by skill" });
    const difficultyGroup = screen.getByRole("group", { name: "Filter by difficulty" });

    fireEvent.click(within(skillGroup).getByRole("button", { name: "Phrase" }));
    expect(cardCount(container)).toBe(28);

    fireEvent.click(within(difficultyGroup).getByRole("button", { name: "Easy" }));
    expect(cardCount(container)).toBe(7);

    fireEvent.click(within(difficultyGroup).getByRole("button", { name: "Medium" }));
    expect(cardCount(container)).toBe(9);

    fireEvent.click(within(difficultyGroup).getByRole("button", { name: "Hard" }));
    expect(cardCount(container)).toBe(12);
  });

  it("separates shown-key fretboard drills from closed-book drills", () => {
    const { container } = renderLibrary();
    const skillGroup = screen.getByRole("group", { name: "Filter by skill" });
    const difficultyGroup = screen.getByRole("group", { name: "Filter by difficulty" });

    fireEvent.click(within(skillGroup).getByRole("button", { name: "Fretboard" }));
    expect(cardCount(container)).toBe(34);

    fireEvent.click(within(difficultyGroup).getByRole("button", { name: "Easy" }));
    expect(cardCount(container)).toBe(6);
    expect(screen.getByText("Octave shapes: both directions")).toBeInTheDocument();
    expect(screen.getByText("All rules: mixed review")).toBeInTheDocument();

    fireEvent.click(within(difficultyGroup).getByRole("button", { name: "Medium" }));
    expect(cardCount(container)).toBe(28);
  });

  it("links day exercises with their library origin", () => {
    const { container } = renderLibrary();

    expect(container.querySelector('a[href="/exercise/day-1-fretboard?from=library"]')).not.toBeNull();
    expect(container.querySelector('a[href="/exercise/fretboard-drill-octave-mixed?from=library"]')).not.toBeNull();
    expect(container.querySelector('a[href="/exercise/fretboard-drill-all-rules?from=library"]')).not.toBeNull();
  });

  it("labels both filter rows", () => {
    renderLibrary();

    const skillGroup = screen.getByRole("group", { name: "Filter by skill" });
    const difficultyGroup = screen.getByRole("group", { name: "Filter by difficulty" });
    expect(within(skillGroup).getByText("Skill")).toBeInTheDocument();
    expect(within(difficultyGroup).getByText("Difficulty")).toBeInTheDocument();
  });

  it("hosts only the exercise catalogue, not the practice tools", () => {
    renderLibrary();

    expect(screen.queryByRole("link", { name: /Practice tools/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Open the fretboard/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /BPM/ })).toBeNull();
  });
});
