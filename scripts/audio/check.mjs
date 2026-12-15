import { existsSync } from "node:fs";
import { chromium } from "@playwright/test";
import { decodeFile, runWorklet, simulateNotes } from "./lib.mjs";

/**
 * Replays the sample recordings through the real detector and asserts how many
 * notes the app would record. Run with `npm run audio:check`.
 */
const SAMPLES = [
  {
    file: "samples/guitar-six-plucks.m4a",
    about: "two low E, two G, two high E plucks",
    notes: ["E2", "E2", "G3", "G3", "E4", "E4"],
  },
  {
    file: "samples/guitar-notes.m4a",
    about: "five separate plucks",
    notes: ["G2", "G3", "A2", "A2", "E4"],
  },
  {
    file: "samples/voice.m4a",
    about: "spoken voice, must never register as a note",
    notes: [],
  },
];

// The recordings are kept out of version control; see scripts/audio/README.md.
const missing = SAMPLES.filter((sample) => !existsSync(sample.file));
if (missing.length > 0) {
  console.error("Missing sample recordings:");
  for (const sample of missing) console.error(`  ${sample.file}`);
  console.error("Put the recordings under samples/ or see scripts/audio/README.md.");
  process.exit(1);
}

const browser = await chromium.launch({ channel: "chrome" });
const rows = [];
let failures = 0;

for (const sample of SAMPLES) {
  const { sampleRate, duration, samples } = await decodeFile(browser, sample.file);
  const emits = simulateNotes(runWorklet(samples, sampleRate), sampleRate);
  const actual = emits.map((emit) => emit.note);
  const ok = actual.length === sample.notes.length && actual.every((note, index) => note === sample.notes[index]);
  if (!ok) failures += 1;
  rows.push({
    sample: sample.file.replace("samples/", ""),
    duration: `${duration.toFixed(1)}s`,
    expected: sample.notes.join(" ") || "—",
    actual: actual.join(" ") || "—",
    result: ok ? "ok" : "FAIL",
  });
}

await browser.close();

console.table(rows);
if (failures > 0) {
  console.error(`\n${failures} sample(s) changed behaviour.`);
  process.exit(1);
}
console.log("\nAll samples match.");
