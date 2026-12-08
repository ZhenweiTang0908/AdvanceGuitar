import { chromium } from "@playwright/test";
import { decodeFile, detectOnsets, noteName, runWorklet, simulateNotes } from "./lib.mjs";

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/audio/analyze.mjs <audio file>");
  process.exit(1);
}

const browser = await chromium.launch({ channel: "chrome" });
const { sampleRate, duration, samples } = await decodeFile(browser, file);
await browser.close();

const frames = runWorklet(samples, sampleRate);
const onsets = detectOnsets(samples, sampleRate);
const emits = simulateNotes(frames, sampleRate);
const voiced = frames.filter((frame) => frame.voiced).length;

console.log(`\n${file}`);
console.log(`${duration.toFixed(2)}s · ${sampleRate} Hz · frames ${frames.length} · voiced ${Math.round((voiced / frames.length) * 100)}%`);
console.log(`onsets (${onsets.length}): ${onsets.map((time) => time.toFixed(2)).join(", ")}`);
console.log(`notes  (${emits.length}): ${emits.map((emit) => `${(emit.at / 1000).toFixed(2)}s ${noteName(emit.frequency)}`).join(", ")}`);
