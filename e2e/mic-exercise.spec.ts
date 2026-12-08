import { expect, test } from "@playwright/test";
import { TARGET_NOTE_WAV } from "./fake-audio";

test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${TARGET_NOTE_WAV}`,
    ],
  },
});

test("keeps showing the heard pitch after the note was judged", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("advance-guitar:progress:v1", JSON.stringify({
      version: 1,
      curriculumVersion: "stage-1-v1",
      results: [],
      dailyLogs: {},
      settings: { answerMode: "microphone", volume: 0.22, preferredTimbre: "mixed" },
    }));
  });

  await page.goto("/#/exercise/day-1-ear?day=1");
  await page.getByRole("button", { name: /Enable detection/ }).click();

  await expect(page.getByText(/Round 2 of 8/)).toBeVisible({ timeout: 25_000 });

  // The bug this guards: the strip used to fall back to "Play one stable note"
  // the moment the note was consumed, even while the string was still ringing.
  // The reference tone now plays automatically, so allow for that pause.
  const strip = page.locator(".mic-strip span");
  await expect(strip).toContainText(/Heard \d+\.\d Hz/, { timeout: 8_000 });
});
