import { expect, test } from "@playwright/test";

test("shows vertical position diagrams from the practice library", async ({ page }) => {
  await page.goto("/#/library");
  await page.getByRole("link", { name: /Open position diagrams/ }).click();

  await expect(page).toHaveURL(/#\/position-diagrams$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Position diagrams");

  const openE = page.locator(".fret-diagram").filter({ has: page.locator("figcaption", { hasText: /^E$/ }) });
  await expect(openE.locator(".fret-diagram__dot")).toHaveCount(3);
  await expect(openE.locator(".fret-diagram__open")).toHaveCount(3);

  const barreA = page.locator(".fret-diagram").filter({ has: page.locator("figcaption", { hasText: /^A$/ }) });
  await expect(barreA.locator(".fret-diagram__fret-number")).toHaveText(["5", "6", "7", "8"]);
  await expect(barreA.locator(".fret-diagram__dot")).toHaveCount(6);
  await expect(barreA.locator(".fret-diagram__open")).toHaveCount(0);
});
