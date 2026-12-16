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
  it("renders the reference sounds and the guitar tool links", () => {
    renderTools();

    expect(screen.getByRole("heading", { level: 1, name: "Practice tools" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /C major I–IV–V–I/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Tonic chord and note/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /60 BPM/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /72 BPM/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /84 BPM/ })).toBeInTheDocument();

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
