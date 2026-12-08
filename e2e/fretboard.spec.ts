import { expect, test } from "@playwright/test";

test("plays the tapped fretboard position", async ({ page }) => {
  await page.goto("/#/fretboard");
  await page.getByRole("button", { name: /String 6, fret 3:/ }).click();

  const readout = page.locator(".fretboard-readout");
  await expect(readout).toContainText("G2");
  await expect(readout).toContainText("98.00 Hz");
});

test("highlights every C and clears the highlight", async ({ page }) => {
  await page.goto("/#/fretboard");

  await page.getByRole("button", { name: /Highlight every C/ }).click();
  await expect(page.locator(".fretboard__cell.is-highlighted")).toHaveCount(6);

  await page.getByRole("button", { name: /Clear highlight/ }).click();
  await expect(page.locator(".fretboard__cell.is-highlighted")).toHaveCount(0);
});

test("is reachable from the practice library", async ({ page }) => {
  await page.goto("/#/library");
  await page.getByRole("link", { name: /Open the fretboard/ }).click();

  await expect(page).toHaveURL(/#\/fretboard$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Fretboard");
});
