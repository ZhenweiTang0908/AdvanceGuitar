import { expect, test } from "@playwright/test";
import { STRUM_MISMATCH_WAV, strumTargetQuality } from "./fake-audio";

test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${STRUM_MISMATCH_WAV}`,
    ],
  },
});

test("names a strum of the other quality, refuses it and keeps the round open", async ({ page }) => {
  const wrong = strumTargetQuality() === "major" ? "Minor" : "Major";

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

  // The detector has to hear the chord (so the player is told what it heard)
  // and still refuse it: this is the wrong-answer path end to end.
  await expect(page.getByText(new RegExp(`That sounded like ${wrong}`))).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Round 1 of 8/)).toBeVisible();
});
