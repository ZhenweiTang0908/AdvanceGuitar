import { expect, test } from "@playwright/test";
import { A2_WAV } from "./fake-audio";

// Chrome's fake capture device feeds a WAV file through the real microphone path,
// so the AudioWorklet detector and the tuner UI are exercised end to end.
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

test("reads a tuned open A string from the microphone", async ({ page }) => {
  await page.goto("/#/tuner");
  await page.getByRole("button", { name: /Start the microphone/ }).click();

  await expect(page.locator(".tuner-note strong")).toHaveText("A2", { timeout: 10_000 });
  await expect(page.locator(".tuner-panel")).toHaveClass(/is-in-tune/, { timeout: 10_000 });

  await page.getByRole("button", { name: /^Stop$/ }).click();
  await expect(page.locator(".tuner-note strong")).toHaveText("—");
});

test("pins a string and offers its reference tone", async ({ page }) => {
  await page.goto("/#/tuner");

  const firstString = page.locator(".tuner-string").first();
  await firstString.click();
  await expect(firstString).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: /Play reference/ })).toBeVisible();
});
