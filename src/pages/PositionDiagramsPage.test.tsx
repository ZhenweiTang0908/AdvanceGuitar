import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PositionDiagramsPage } from "./PositionDiagramsPage";
import { I18nProvider } from "../i18n";

describe("PositionDiagramsPage", () => {
  it("shows first-position and higher-position diagrams", () => {
    const { container } = render(<I18nProvider><PositionDiagramsPage /></I18nProvider>);

    expect(screen.getByRole("heading", { level: 1, name: "Position diagrams" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "First position · frets 0–4" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Higher positions · frets 5–8" })).toBeInTheDocument();
    expect(container.querySelectorAll(".fret-diagram")).toHaveLength(6);

    const first = container.querySelectorAll(".fret-diagram")[0];
    expect(first?.querySelectorAll(".fret-diagram__dot")).toHaveLength(3);
    expect(first?.querySelectorAll(".fret-diagram__open")).toHaveLength(3);

    const higher = container.querySelectorAll(".fret-diagram")[4];
    expect(higher?.querySelectorAll(".fret-diagram__dot")).toHaveLength(6);
    expect(higher?.querySelectorAll(".fret-diagram__open")).toHaveLength(0);
  });
});
