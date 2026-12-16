import { expect, test } from "@playwright/test";

test("shows the CAGED chord shapes from the guide on the tools page", async ({ page }) => {
  await page.goto("/#/tools");
  await page.getByRole("link", { name: /Open position diagrams/ }).click();

  await expect(page).toHaveURL(/#\/position-diagrams$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Position diagrams");
  await expect(page.getByRole("heading", { level: 2, name: "CAGED major triads · D–F♯–A" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "CAGED minor triads · D–F–A" })).toBeVisible();
  await expect(page.locator(".fret-diagram")).toHaveCount(10);

  const majorGrid = page.locator(".fret-diagram-grid").nth(0);
  const minorGrid = page.locator(".fret-diagram-grid").nth(1);
  await expect(majorGrid.locator(".fret-diagram")).toHaveCount(5);
  await expect(minorGrid.locator(".fret-diagram")).toHaveCount(5);

  const majorC = majorGrid.locator(".fret-diagram").nth(0);
  await expect(majorC.locator("figcaption")).toHaveText("C shape");
  await expect(majorC.locator(".fret-diagram__fret-number")).toHaveText(["1", "2", "3", "4", "5"]);
  await expect(majorC.locator(".fret-diagram__dot")).toHaveCount(5);
  await expect(majorC.locator(".fret-diagram__dot--root")).toHaveCount(2);
  await expect(majorC.locator(".fret-diagram__dot--root")).toHaveText(["R", "R"]);

  const minorC = minorGrid.locator(".fret-diagram").nth(0);
  await expect(minorC.locator("figcaption")).toHaveText("C shape");
  await expect(minorC.locator(".fret-diagram__dot")).toHaveCount(5);
  const minorLabels = await minorC.locator(".fret-diagram__dot--labeled").allTextContents();
  expect(minorLabels.sort()).toEqual(["5", "R", "R", "b3", "b3"]);

  const majorD = majorGrid.locator(".fret-diagram").nth(4);
  await expect(majorD.locator(".fret-diagram__fret-number")).toHaveText(["0", "1", "2", "3", "4"]);
  await expect(majorD.locator(".fret-diagram__dot")).toHaveCount(4);
  await expect(majorD.locator(".fret-diagram__dot--root")).toHaveCount(2);
});
