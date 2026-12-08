import { expect, test } from "@playwright/test";
import { A2_WAV } from "./fake-audio";
import { openPhraseWithMic } from "./phrase-helpers";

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

test("a sustained note fills one slot, not the whole phrase", async ({ page }) => {
  await openPhraseWithMic(page);

  const slots = page.locator(".phrase-slots span");
  await expect(slots.first()).toHaveText("A2", { timeout: 20_000 });

  // The day-1 phrase has two slots; holding one note must not fill both.
  await expect(slots.nth(1)).toHaveText("?", { timeout: 5_000 });
  await expect(slots.nth(1)).toHaveText("?", { timeout: 1_000 });
});
