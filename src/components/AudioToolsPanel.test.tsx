import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AudioToolsPanel } from "./AudioToolsPanel";
import { I18nProvider } from "../i18n";

const { resumeAudio, startMetronome, stopMetronome } = vi.hoisted(() => ({
  resumeAudio: vi.fn(async () => {}),
  startMetronome: vi.fn(),
  stopMetronome: vi.fn(),
}));

vi.mock("../audio/engine", () => ({ resumeAudio, startMetronome, stopMetronome }));

function renderPanel() {
  return render(<I18nProvider><AudioToolsPanel /></I18nProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe("AudioToolsPanel", () => {
  it("starts at the chosen tempo with one toggle button and stops on a second press", async () => {
    renderPanel();
    const slider = screen.getByRole("slider", { name: "Tempo" });
    expect(slider).toHaveAttribute("min", "40");
    expect(slider).toHaveAttribute("max", "200");
    expect(screen.getByText("80 BPM")).toBeInTheDocument();

    fireEvent.change(slider, { target: { value: "128" } });
    expect(screen.getByText("128 BPM")).toBeInTheDocument();

    const start = screen.getByRole("button", { name: /^Start$/ });
    fireEvent.click(start);
    await waitFor(() => expect(startMetronome).toHaveBeenCalledWith(128));
    expect(start).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /^Stop$/ })).toBe(start);

    fireEvent.click(start);
    expect(stopMetronome).toHaveBeenCalled();
    expect(start).toHaveAttribute("aria-pressed", "false");
    expect(start).toHaveTextContent("Start");
  });

  it("restarts the running metronome at a new tempo", async () => {
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: /^Start$/ }));
    await waitFor(() => expect(startMetronome).toHaveBeenCalledWith(80));

    fireEvent.change(screen.getByRole("slider", { name: "Tempo" }), { target: { value: "96" } });
    expect(startMetronome).toHaveBeenLastCalledWith(96);
  });

  it("stops the metronome when the panel unmounts", async () => {
    const { unmount } = renderPanel();
    fireEvent.click(screen.getByRole("button", { name: /^Start$/ }));
    await waitFor(() => expect(startMetronome).toHaveBeenCalledWith(80));

    unmount();
    expect(stopMetronome).toHaveBeenCalled();
  });
});
