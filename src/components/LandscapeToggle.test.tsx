import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LandscapeToggle } from "./LandscapeToggle";
import { I18nProvider } from "../i18n";

describe("LandscapeToggle", () => {
  it("toggles the landscape class on the root element", () => {
    const { unmount } = render(<I18nProvider><LandscapeToggle /></I18nProvider>);
    const button = screen.getByRole("button", { name: "Landscape" });

    expect(document.documentElement).not.toHaveClass("is-landscape");
    fireEvent.click(button);
    expect(document.documentElement).toHaveClass("is-landscape");
    expect(screen.getByRole("button", { name: "Exit landscape" })).toHaveAttribute("aria-pressed", "true");

    unmount();
    expect(document.documentElement).not.toHaveClass("is-landscape");
  });

  it("removes the landscape class when toggled off", () => {
    render(<I18nProvider><LandscapeToggle /></I18nProvider>);

    fireEvent.click(screen.getByRole("button", { name: "Landscape" }));
    expect(document.documentElement).toHaveClass("is-landscape");

    fireEvent.click(screen.getByRole("button", { name: "Exit landscape" }));
    expect(document.documentElement).not.toHaveClass("is-landscape");
    expect(screen.getByRole("button", { name: "Landscape" })).toHaveAttribute("aria-pressed", "false");
  });
});
