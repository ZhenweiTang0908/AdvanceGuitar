import { expect, test } from "@playwright/test";
import { STRUM_WAV } from "./fake-audio";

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

test("names a strummed triad and advances the round", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("advance-guitar:progress:v1", JSON.stringify({
      version: 1,
      curriculumVersion: "stage-1-v1",
      results: [],
      dailyLogs: {},
      settings: { answerMode: "microphone", volume: 0.22, preferredTimbre: "mixed" },
    }));
  });

  await page.goto("/#/exercise/harmony-strum-major-minor");
  await page.getByRole("button", { name: /Enable detection/ }).click();

  // This guards the whole chain: worklet registration, the second node on the
  // stream, the frame tracker and the grading effect.
  await expect(page.getByText(/Round 2 of 8/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Round 1 of 8/)).toHaveCount(0);
});
