import { expect, test } from "@playwright/test";

test("plays the tapped fretboard position", async ({ page }) => {
  await page.goto("/#/fretboard");
  await page.getByRole("button", { name: /String 6, fret 3:/ }).click();

  const readout = page.locator(".fretboard-readout");
  await expect(readout).toContainText("G2");
  await expect(readout).toContainText("98.00 Hz");
});

test("limits note names to the chosen position", async ({ page }) => {
  await page.goto("/#/fretboard");
  const cell = (string: number, fret: number) => page.getByRole("button", { name: new RegExp(`String ${string}, fret ${fret}:`) });

  await expect(cell(6, 5)).toHaveText("A");
  await page.getByRole("button", { name: /1st position · 0–4/ }).click();
  await expect(cell(6, 0)).toHaveText("E");
  await expect(cell(6, 3)).toHaveText("G");
  await expect(cell(6, 5)).toHaveText("");

  await page.getByRole("button", { name: /All frets/ }).click();
  await expect(cell(6, 5)).toHaveText("A");

  await expect(page.locator(".fretboard__label")).toHaveText(["1", "2", "3", "4", "5", "6"]);
  await expect(page.locator(".fretboard__label small")).toHaveCount(0);
});

test("is reachable from the main navigation", async ({ page }) => {
  await page.goto("/#/library");
  await page.locator("nav:visible").getByRole("link", { name: /Practice tools/ }).click();
  await expect(page).toHaveURL(/#\/tools$/);
  await page.getByRole("link", { name: /Open the fretboard/ }).click();

  await expect(page).toHaveURL(/#\/fretboard$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Fretboard");
});

test("returns from a library exercise to the practice library", async ({ page }) => {
  await page.goto("/#/library");
  const card = page.locator('a.exercise-card[href*="day-1-fretboard"][href*="from=library"]');
  await expect(card).toHaveCount(1);
  await card.click();

  await expect(page).toHaveURL(/#\/exercise\/day-1-fretboard\?from=library$/);
  await page.getByRole("link", { name: /^Back$/ }).click();
  await expect(page).toHaveURL(/#\/library$/);
});

test("shows a marked key on a fretboard drill and accepts the matching octave shape", async ({ page }) => {
  await page.goto("/#/exercise/fretboard-drill-octave-mixed?from=library");
  await expect(page.getByText(/Round 1 of 8/)).toBeVisible();

  const reference = page.locator(".fretboard__cell.is-reference");
  await expect(reference).toHaveCount(1);
  await expect(reference).not.toHaveText("");

  const prompt = (await page.getByRole("heading", { level: 2 }).textContent()) ?? "";
  const parsed = /The marked key is .+ on string (\d), fret (\d+)\. Find the same note one octave (higher|lower) on string (\d)\./.exec(prompt);
  expect(parsed).not.toBeNull();
  const [, referenceString, referenceFret, direction, targetString] = parsed!;
  const pathIncludesB = Math.min(Number(referenceString), Number(targetString)) <= 2
    && Math.max(Number(referenceString), Number(targetString)) >= 2;
  const shift = pathIncludesB ? 3 : 2;
  const targetFret = Number(referenceFret) + (direction === "higher" ? shift : -shift);

  await page.getByRole("button", { name: new RegExp(`String ${targetString}, fret ${targetFret}:`) }).click();
  await expect(page.getByText(/Round 2 of 8/)).toBeVisible();
});
