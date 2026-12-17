import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { ToolsPage } from "./ToolsPage";
import { I18nProvider } from "../i18n";

beforeEach(() => localStorage.clear());

function renderTools() {
  return render(
    <I18nProvider>
      <MemoryRouter>
        <ToolsPage />
      </MemoryRouter>
    </I18nProvider>,
  );
}

describe("ToolsPage", () => {
  it("renders the metronome and the guitar tool links", () => {
    renderTools();

    expect(screen.getByRole("heading", { level: 1, name: "Practice tools" })).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: "Tempo" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Start$/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /BPM/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /C major/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Tonic/ })).toBeNull();

    expect(screen.getByRole("link", { name: /Open the fretboard/ })).toHaveAttribute("href", "/fretboard");
    expect(screen.getByRole("link", { name: /Open the tuner/ })).toHaveAttribute("href", "/tuner");
    expect(screen.getByRole("link", { name: /Open position diagrams/ })).toHaveAttribute("href", "/position-diagrams");
  });

  it("does not render the exercise catalogue", () => {
    renderTools();

    expect(screen.queryByRole("group", { name: "Filter by skill" })).toBeNull();
    expect(document.querySelector(".exercise-list")).toBeNull();
  });
});
