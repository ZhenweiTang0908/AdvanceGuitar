import { expect, test } from "@playwright/test";
import { STRUM_WAV, strumTargetQuality } from "./fake-audio";

test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${STRUM_WAV}`,
    ],
  },
});

test("shows what the detector hears and logs it", async ({ page }) => {
  const expected = strumTargetQuality() === "minor" ? "Minor" : "Major";

  await page.goto("/#/chord-check");
  await page.getByRole("button", { name: /Start the microphone/ }).click();

  await expect(page.locator(".tuner-note strong")).toHaveText(expected, { timeout: 30_000 });
  await expect(page.locator(".chord-events li").first()).toContainText(expected);
});
