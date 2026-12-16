import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CAGED_MAJOR_TRIADS, CAGED_MINOR_TRIADS, PositionDiagramsPage } from "./PositionDiagramsPage";
import { I18nProvider } from "../i18n";
import { midiForPosition } from "../music/fretboard";

function dotLabels(element: Element): string[] {
  return [...element.querySelectorAll(".fret-diagram__dot")].map((node) => node.textContent ?? "").sort();
}

describe("PositionDiagramsPage", () => {
  it("shows the CAGED major and minor triad shapes from the guide", () => {
    const { container } = render(<I18nProvider><PositionDiagramsPage /></I18nProvider>);

    expect(screen.getByRole("heading", { level: 1, name: "Position diagrams" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "CAGED major triads · D–F♯–A" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "CAGED minor triads · D–F–A" })).toBeInTheDocument();
    expect(container.querySelectorAll(".fret-diagram")).toHaveLength(10);

    const captions = [...container.querySelectorAll(".fret-diagram__label")].map((node) => node.textContent);
    expect(captions).toEqual([
      "C shape", "A shape", "G shape", "E shape", "D shape",
      "C shape", "A shape", "G shape", "E shape", "D shape",
    ]);

    const diagrams = [...container.querySelectorAll(".fret-diagram")];
    const majorC = diagrams[0];
    const minorC = diagrams[5];

    expect(majorC.querySelectorAll(".fret-diagram__dot")).toHaveLength(5);
    expect(majorC.querySelectorAll(".fret-diagram__dot--root")).toHaveLength(2);
    expect(dotLabels(majorC)).toEqual(["3", "3", "5", "R", "R"]);
    expect(minorC.querySelectorAll(".fret-diagram__dot")).toHaveLength(5);
    expect(dotLabels(minorC)).toEqual(["5", "R", "R", "b3", "b3"]);
  });

  it("keeps the full CAGED fret windows and the open D-shape root", () => {
    const { container } = render(<I18nProvider><PositionDiagramsPage /></I18nProvider>);
    const diagrams = [...container.querySelectorAll(".fret-diagram")];

    expect([...diagrams[1].querySelectorAll(".fret-diagram__fret-number")].map((node) => node.textContent))
      .toEqual(["5", "6", "7", "8", "9"]);
    expect([...diagrams[3].querySelectorAll(".fret-diagram__fret-number")].map((node) => node.textContent))
      .toEqual(["9", "10", "11", "12", "13"]);

    const majorD = diagrams[4];
    expect([...majorD.querySelectorAll(".fret-diagram__fret-number")].map((node) => node.textContent))
      .toEqual(["0", "1", "2", "3", "4"]);
    expect(majorD.querySelectorAll(".fret-diagram__dot")).toHaveLength(4);
    expect(majorD.querySelectorAll(".fret-diagram__dot--root")).toHaveLength(2);
    expect(majorD.querySelectorAll(".fret-diagram__open")).toHaveLength(0);
  });

  it("maps every mark to the chord tone named inside the dot", () => {
    const majorPitchClasses: Record<string, number> = { R: 2, 3: 6, 5: 9 };
    const minorPitchClasses: Record<string, number> = { R: 2, b3: 5, 5: 9 };

    for (const example of CAGED_MAJOR_TRIADS) {
      for (const mark of example.marks) {
        const pitchClass = ((midiForPosition(mark.string, mark.fret) % 12) + 12) % 12;
        expect(pitchClass).toBe(majorPitchClasses[mark.tone ?? ""]);
        expect(Boolean(mark.isRoot)).toBe(mark.tone === "R");
      }
    }
    for (const example of CAGED_MINOR_TRIADS) {
      for (const mark of example.marks) {
        const pitchClass = ((midiForPosition(mark.string, mark.fret) % 12) + 12) % 12;
        expect(pitchClass).toBe(minorPitchClasses[mark.tone ?? ""]);
        expect(Boolean(mark.isRoot)).toBe(mark.tone === "R");
      }
    }
  });
});
