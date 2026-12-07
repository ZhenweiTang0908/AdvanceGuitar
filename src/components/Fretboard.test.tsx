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

  it("marks highlighted midi notes", () => {
    renderBoard(<Fretboard highlighted={[40]} />);

    expect(screen.getByRole("button", { name: /String 6, fret 0:/ })).toHaveClass("is-highlighted");
    expect(screen.getByRole("button", { name: /String 6, fret 1:/ })).not.toHaveClass("is-highlighted");
  });

  it("shows the current position as active", () => {
    renderBoard(<Fretboard active={{ string: 2, fret: 5 }} />);

    expect(screen.getByRole("button", { name: /String 2, fret 5:/ })).toHaveClass("is-active");
  });

  it("can hide the note names inside the cells", () => {
    renderBoard(<Fretboard showNoteNames={false} />);

    expect(screen.getByRole("button", { name: /String 6, fret 0:/ }).textContent).toBe("");
  });
});
