import { expect, test } from "@playwright/test";
import { A2_WAV } from "./fake-audio";

test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${A2_WAV}`,
    ],
  },
});

test("keeps the microphone open while navigating between pages", async ({ page }) => {
  await page.goto("/#/settings");
  await page.getByRole("button", { name: /Start calibration/ }).click();
  await expect(page.locator(".mic-readout strong")).toHaveText("Listening", { timeout: 10_000 });

  await page.locator("nav:visible").getByRole("link", { name: /Practice library/ }).click();
  await page.locator("nav:visible").getByRole("link", { name: /Practice tools/ }).click();
  await page.getByRole("link", { name: /Open the tuner/ }).click();

  await expect(page).toHaveURL(/#\/tuner$/);
  await expect(page.getByRole("button", { name: /^Stop$/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Start the microphone/ })).toHaveCount(0);
});

test("reopens the microphone after a reload on the next tap", async ({ page }) => {
  await page.goto("/#/tuner");
  await page.getByRole("button", { name: /Start the microphone/ }).click();
  await expect(page.getByRole("button", { name: /^Stop$/ })).toBeVisible({ timeout: 10_000 });

  await page.reload();
  await expect(page.getByRole("button", { name: /Start the microphone/ })).toBeVisible();

  await page.getByRole("heading", { level: 1 }).click();

  await expect(page.getByRole("button", { name: /^Stop$/ })).toBeVisible({ timeout: 10_000 });
});
