import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FretboardPage } from "./FretboardPage";
import { I18nProvider } from "../i18n";

function renderPage() {
  return render(<I18nProvider><FretboardPage /></I18nProvider>);
}

function cell(string: number, fret: number): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(`String ${string}, fret ${fret}:`) });
}

describe("FretboardPage", () => {
  it("shows note names everywhere until a position is chosen", () => {
    renderPage();

    expect(cell(6, 0).textContent).toBe("E");
    expect(cell(6, 5).textContent).toBe("A");
    expect(screen.queryByRole("button", { name: /Highlight every C/ })).toBeNull();
  });

  it("limits note names to the chosen position", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: /1st position · 0–4/ }));

    expect(cell(6, 0).textContent).toBe("E");
    expect(cell(6, 3).textContent).toBe("G");
    expect(cell(6, 5).textContent).toBe("");
    expect(cell(1, 12).textContent).toBe("");
  });

  it("switches between positions and back to all frets", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: /2nd position · 5–8/ }));
    expect(cell(6, 5).textContent).toBe("A");
    expect(cell(6, 0).textContent).toBe("");

    fireEvent.click(screen.getByRole("button", { name: /All frets/ }));
    expect(cell(6, 0).textContent).toBe("E");
    expect(cell(6, 5).textContent).toBe("A");
  });
});
