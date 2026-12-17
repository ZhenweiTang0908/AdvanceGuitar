import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { Fretboard } from "./Fretboard";
import { I18nProvider } from "../i18n";

function renderBoard(element: ReactElement) {
  return render(<I18nProvider>{element}</I18nProvider>);
}

describe("Fretboard", () => {
  it("reports the tapped position", () => {
    const onPress = vi.fn();
    renderBoard(<Fretboard onPress={onPress} />);

    fireEvent.click(screen.getByRole("button", { name: /String 6, fret 3:/ }));

    expect(onPress).toHaveBeenCalledWith({ string: 6, fret: 3, midi: 43 });
  });

  it("renders the open string as fret zero", () => {
    const onPress = vi.fn();
    renderBoard(<Fretboard onPress={onPress} />);

    fireEvent.click(screen.getByRole("button", { name: /String 1, fret 0:/ }));

    expect(onPress).toHaveBeenCalledWith({ string: 1, fret: 0, midi: 64 });
  });

  it("shows note names only inside the given fret window", () => {
    renderBoard(<Fretboard noteRange={{ from: 0, to: 4 }} />);

    expect(screen.getByRole("button", { name: /String 6, fret 0:/ }).textContent).toBe("E");
    expect(screen.getByRole("button", { name: /String 6, fret 4:/ }).textContent).toBe("G#");
    expect(screen.getByRole("button", { name: /String 6, fret 5:/ }).textContent).toBe("");
  });

  it("keeps a marked reference key readable outside the note window", () => {
    renderBoard(<Fretboard showNoteNames={false} noteRange={{ from: 0, to: 4 }} reference={{ string: 6, fret: 5 }} />);

    expect(screen.getByRole("button", { name: /String 6, fret 5:/ }).textContent).toBe("A");
  });

  it("labels the strings with their numbers only", () => {
    const { container } = renderBoard(<Fretboard />);
    const labels = [...container.querySelectorAll(".fretboard__label")].map((node) => node.textContent);

    expect(labels).toEqual(["1", "2", "3", "4", "5", "6"]);
  });

  it("shows the current position as active", () => {
    renderBoard(<Fretboard active={{ string: 2, fret: 5 }} />);

    expect(screen.getByRole("button", { name: /String 2, fret 5:/ })).toHaveClass("is-active");
  });

  it("can hide the note names inside the cells", () => {
    renderBoard(<Fretboard showNoteNames={false} />);

    expect(screen.getByRole("button", { name: /String 6, fret 0:/ }).textContent).toBe("");
  });

  it("shows the note name without the octave", () => {
    renderBoard(<Fretboard />);

    // Fret 3 on the low E string is G: the octave belongs to the string, not to
    // the cell, so the same G appears as G on every string it sits on.
    expect(screen.getByRole("button", { name: /String 6, fret 3:/ }).textContent).toBe("G");
    expect(screen.getByRole("button", { name: /String 1, fret 3:/ }).textContent).toBe("G");
  });

  it("shows a marked reference key even when note names are hidden", () => {
    renderBoard(<Fretboard showNoteNames={false} reference={{ string: 6, fret: 3 }} />);

    const reference = screen.getByRole("button", { name: /String 6, fret 3:/ });
    expect(reference).toHaveClass("is-reference");
    expect(reference.textContent).toBe("G");
    expect(screen.getByRole("button", { name: /String 6, fret 4:/ }).textContent).toBe("");
  });

  it("leaves sharp positions blank when accidentals are hidden", () => {
    renderBoard(<Fretboard showAccidentals={false} />);

    // Low E: fret 1 is F, fret 2 is F#, fret 3 is G.
    expect(screen.getByRole("button", { name: /String 6, fret 1:/ }).textContent).toBe("F");
    expect(screen.getByRole("button", { name: /String 6, fret 2:/ }).textContent).toBe("");
    expect(screen.getByRole("button", { name: /String 6, fret 3:/ }).textContent).toBe("G");
  });
});
