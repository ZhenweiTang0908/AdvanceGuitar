import { expect, test } from "@playwright/test";
import { PHRASE_WAV } from "./fake-audio";
import { openPhraseWithMic } from "./phrase-helpers";

test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${PHRASE_WAV}`,
    ],
  },
});

test("grades a full phrase without submit and clears it for the next attempt", async ({ page }) => {
  await openPhraseWithMic(page);

  const feedback = page.locator(".inline-feedback");
  await expect(feedback).toContainText(/too low|too high/, { timeout: 30_000 });
  await expect(page.getByText(/Round 1 of 5/)).toBeVisible();

  // Cleared straight after grading, during the silence that follows the plucks.
  await expect(page.locator(".phrase-slots span").first()).toHaveText("?", { timeout: 1_500 });
});
