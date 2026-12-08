import { expect, test } from "@playwright/test";

test("fretboard exercise advances when the note is tapped on the neck", async ({ page }) => {
  await page.goto("/#/exercise/day-1-fretboard?day=1");
  await expect(page.getByText(/Round 1 of 8/)).toBeVisible();

  // Closed book: the neck is numbered but the note names are hidden.
  await expect(page.locator(".fretboard__fret")).toHaveCount(13);
  await expect(page.locator(".fretboard__fret").nth(3)).toHaveText("3");
  await expect(page.locator(".fretboard__cell").first()).toHaveText("");

  const prompt = (await page.getByRole("heading", { level: 2 }).textContent()) ?? "";
  const parsed = /Find (.+) on string (\d)/.exec(prompt);
  expect(parsed).not.toBeNull();
  const [, note, stringNumber] = parsed!;

  await page.getByRole("button", { name: new RegExp(`String ${stringNumber}, fret \\d+: ${note}`) }).click();

  await expect(page.getByText(/Round 2 of 8/)).toBeVisible();
});

test("reveals the answer on the board instead of guessing", async ({ page }) => {
  await page.goto("/#/exercise/day-1-fretboard?day=1");

  await page.getByRole("button", { name: /Show answer/ }).click();

  await expect(page.locator(".fretboard__cell.is-target")).toHaveCount(1);
  await expect(page.getByText(/The answer is/)).toBeVisible();

  await page.getByRole("button", { name: /^Continue$/ }).click();
  await expect(page.getByText(/Round 2 of 8/)).toBeVisible();
});
