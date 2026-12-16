import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { FretDiagram } from "./FretDiagram";
import { I18nProvider } from "../i18n";

function renderDiagram(element: ReactElement) {
  return render(<I18nProvider>{element}</I18nProvider>);
}

beforeEach(() => localStorage.clear());

describe("FretDiagram", () => {
  it("marks pressed positions with black dots and open strings with circles above the nut", () => {
    const { container } = renderDiagram(
      <FretDiagram
        label="E"
        marks={[
          { string: 6, fret: 0 }, { string: 5, fret: 2 }, { string: 4, fret: 2 },
          { string: 3, fret: 1 }, { string: 2, fret: 0 }, { string: 1, fret: 0 },
        ]}
      />,
    );

    expect(container.querySelectorAll(".fret-diagram__dot")).toHaveLength(3);
    expect(container.querySelectorAll(".fret-diagram__open")).toHaveLength(3);
    // Open row plus frets 1-4, six strings each.
    expect(container.querySelectorAll(".fret-diagram__cell")).toHaveLength(24);
    expect(container.querySelectorAll(".fret-diagram__open-cell")).toHaveLength(6);
    expect([...container.querySelectorAll(".fret-diagram__fret-number")].map((node) => node.textContent))
      .toEqual(["0", "1", "2", "3", "4"]);
    expect(screen.getByRole("img")).toHaveAccessibleName(/^E: String 6 · open/);
  });

  it("shows only the requested fret window and numbers its frets", () => {
    const { container } = renderDiagram(
      <FretDiagram
        label="A"
        fromFret={5}
        toFret={8}
        marks={[
          { string: 6, fret: 5 }, { string: 5, fret: 7 }, { string: 4, fret: 7 },
          { string: 3, fret: 6 }, { string: 2, fret: 5 }, { string: 1, fret: 5 },
        ]}
      />,
    );

    expect([...container.querySelectorAll(".fret-diagram__fret-number")].map((node) => node.textContent))
      .toEqual(["5", "6", "7", "8"]);
    expect(container.querySelectorAll(".fret-diagram__dot")).toHaveLength(6);
    expect(container.querySelectorAll(".fret-diagram__open-cell")).toHaveLength(0);
    expect(container.querySelector(".fret-diagram__cell--top")).not.toBeNull();
    expect(container.querySelector(".fret-diagram__cell--nut")).toBeNull();
  });

  it("ignores marks outside the window and duplicates", () => {
    const { container } = renderDiagram(
      <FretDiagram
        marks={[
          { string: 6, fret: 0 }, { string: 6, fret: 0 }, { string: 6, fret: 2 },
          { string: 6, fret: 9 }, { string: 3, fret: 2 },
        ]}
      />,
    );

    expect(container.querySelectorAll(".fret-diagram__dot")).toHaveLength(2);
    expect(container.querySelectorAll(".fret-diagram__open")).toHaveLength(1);
  });

  it("labels the strings with numbers and open-string names", () => {
    const { container } = renderDiagram(<FretDiagram />);
    const labels = [...container.querySelectorAll(".fret-diagram__string-label")].map((node) => node.textContent);

    expect(labels).toEqual(["6E", "5A", "4D", "3G", "2B", "1E"]);
  });

  it("uses H for the B string in German", () => {
    localStorage.setItem("advance-guitar:language:v1", "de");
    const { container } = renderDiagram(<FretDiagram />);
    const labels = [...container.querySelectorAll(".fret-diagram__string-label")].map((node) => node.textContent);

    expect(labels[4]).toBe("2H");
  });

  it("labels chord tones inside the dots and accents roots", () => {
    const { container } = renderDiagram(
      <FretDiagram
        label="C shape"
        fromFret={1}
        toFret={5}
        marks={[
          { string: 5, fret: 5, tone: "R", isRoot: true },
          { string: 4, fret: 4, tone: "3" },
        ]}
      />,
    );

    const root = container.querySelector(".fret-diagram__dot--root");
    expect(root).toHaveTextContent("R");
    expect(root).toHaveClass("fret-diagram__dot--labeled");
    expect(container.querySelectorAll(".fret-diagram__dot--labeled")).toHaveLength(2);
    expect(screen.getByRole("img")).toHaveAccessibleName(/^C shape: String 5 · fret 5 \(R\)/);
  });

  it("can label an open string when it is a chord tone", () => {
    const { container } = renderDiagram(
      <FretDiagram marks={[{ string: 4, fret: 0, tone: "R", isRoot: true }]} />,
    );

    expect(container.querySelector(".fret-diagram__dot--root")).toHaveTextContent("R");
    expect(container.querySelectorAll(".fret-diagram__open")).toHaveLength(0);
    expect(screen.getByRole("img")).toHaveAccessibleName(/String 4 · open \(R\)/);
  });
});
