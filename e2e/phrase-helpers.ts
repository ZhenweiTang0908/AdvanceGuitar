import type { Page } from "@playwright/test";

export async function openPhraseWithMic(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("advance-guitar:progress:v1", JSON.stringify({
      version: 1,
      curriculumVersion: "stage-1-v1",
      results: [],
      dailyLogs: {},
      settings: { answerMode: "microphone", volume: 0.22, preferredTimbre: "mixed" },
    }));
  });
  await page.goto("/#/exercise/day-1-phrase?day=1");
  await page.getByRole("button", { name: /Enable detection/ }).click();
}
