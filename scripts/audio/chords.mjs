import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "@playwright/test";
import { decodeFile } from "./lib.mjs";

/**
 * Measures how reliably a strummed triad's quality can be named from a real
 * guitar recording.
 *
 *   npm run audio:chords                 # measure samples/chords/
 *   npm run audio:chords -- --synth      # same pipeline, synthetic input
 *   npm run audio:chords -- --verbose    # one row per file, with its strums
 *
 * Recordings are described in samples/chords/README.md. A file holds one chord
 * and may be strummed several times.
 *
 * The decision never depends on finding the strums. Every analysis hop of the
 * whole recording votes, so a missed or spurious attack cannot change the
 * verdict; the strum count is reported as context only.
 *
 * The point of this script is to turn "can the microphone recognise chords?"
 * into a number, including the two rates that decide whether a drill is fair:
 * how often a wrong chord is accepted, and how often a right one is refused.
 */

const SOURCE_PATH = "src/audio/chord/chord-analysis.js";
const DEFAULT_DIR = "samples/chords";
const QUALITY_LABELS = ["major", "minor", "diminished", "augmented"];
const NEGATIVE_LABEL = "negative";
const ABSTAIN = "ABSTAIN";
const EXTENSIONS = new Set([".wav", ".m4a", ".mp3", ".aac", ".flac", ".ogg"]);
/** A drill is only fair well below both rates. */
const MAX_FALSE_ACCEPT = 0.05;
const MAX_FALSE_REJECT = 0.1;

/** A handful of confident frames is not a decision: at least a third must agree. */
const DECISION_QUORUM = 0.3;
/** A quality that keeps a quarter of the frames is a second chord, not noise. */
const MIXED_SHARE = 0.25;

const cliArgs = process.argv.slice(2);
const synthOnly = cliArgs.includes("--synth");
const verbose = cliArgs.includes("--verbose");
const directory = cliArgs.find((argument) => !argument.startsWith("--")) ?? DEFAULT_DIR;

/** Shapes a guitarist would actually play, low string first. */
const SYNTH_CASES = [
  { expected: "major", midis: [48, 52, 55, 60, 64] },
  { expected: "major", midis: [45, 49, 52, 57, 61] },
  { expected: "minor", midis: [45, 52, 57, 60, 64] },
  { expected: "minor", midis: [43, 50, 55, 58, 62] },
  { expected: "diminished", midis: [47, 53, 59, 62] },
  { expected: "augmented", midis: [48, 52, 56, 60] },
  { expected: NEGATIVE_LABEL, midis: [40] },
  { expected: NEGATIVE_LABEL, midis: [47, 52] },
];

function loadChordAnalysis() {
  const source = readFileSync(SOURCE_PATH, "utf8");
  // The analysis file is self-contained on purpose; evaluate it like the audio
  // worklets so this script always measures the code the app would ship.
  return new Function(`${source}; return ChordAnalysis;`)();
}

/** Majority vote over every analysis hop of the recording. */
function summarizeFrames(frames) {
  const active = frames.filter((frame) => frame.active);
  const votes = new Map();
  for (const frame of active) {
    if (!frame.decided || !frame.quality) continue;
    votes.set(frame.quality, (votes.get(frame.quality) ?? 0) + 1);
  }

  const decidedFrames = [...votes.values()].reduce((total, count) => total + count, 0);
  const quorum = Math.max(2, Math.ceil(active.length * DECISION_QUORUM));
  const ordered = [...votes.entries()].sort((left, right) => right[1] - left[1]);

  let predicted = ABSTAIN;
  if (ordered.length > 0 && decidedFrames >= quorum && ordered[0][1] * 2 > decidedFrames) {
    predicted = ordered[0][0];
  }

  const runnerUp = ordered[1];
  const mixed = decidedFrames >= 4 && runnerUp !== undefined && runnerUp[1] / decidedFrames >= MIXED_SHARE;

  const strongest = active.reduce((winner, frame) => {
    if (!frame.decided) return winner;
    if (!winner) return frame;
    return (frame.score ?? 0) + (frame.margin ?? 0) > (winner.score ?? 0) + (winner.margin ?? 0) ? frame : winner;
  }, undefined);

  return {
    predicted,
    activeFrames: active.length,
    decidedFrames,
    mixed,
    notes: strongest ? (strongest.notes ?? []).map((note) => note.midi).join(" ") : "",
  };
}

function collectRecordings(root) {
  if (!existsSync(root)) return [];
  const files = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const label = entry.name;
    if (!QUALITY_LABELS.includes(label) && label !== NEGATIVE_LABEL) continue;
    const folder = join(root, label);
    for (const file of readdirSync(folder)) {
      if (!EXTENSIONS.has(extname(file).toLowerCase())) continue;
      files.push({ expected: label, path: join(folder, file) });
    }
  }
  return files.sort((left, right) => left.path.localeCompare(right.path));
}

function evaluate(rows) {
  let decided = 0;
  let correct = 0;
  let falseAccept = 0;
  let falseReject = 0;
  let negativeAccepted = 0;

  for (const row of rows) {
    const expectedIsQuality = row.expected !== NEGATIVE_LABEL;
    if (row.predicted !== ABSTAIN) {
      decided += 1;
      if (row.predicted === row.expected) correct += 1;
      else {
        falseAccept += 1;
        if (!expectedIsQuality) negativeAccepted += 1;
      }
    } else if (expectedIsQuality) {
      falseReject += 1;
    }
  }

  const total = rows.length;
  return {
    total,
    decided,
    correct,
    falseAccept,
    falseReject,
    negativeAccepted,
    falseAcceptRate: total > 0 ? falseAccept / total : 0,
    falseRejectRate: total > 0 ? falseReject / total : 0,
    accuracyAmongDecided: decided > 0 ? correct / decided : 0,
  };
}

function printMatrix(rows) {
  const labels = [...QUALITY_LABELS, NEGATIVE_LABEL];
  const columns = [...QUALITY_LABELS, ABSTAIN];
  const width = Math.max(...labels.map((label) => label.length), "expected".length) + 2;
  const cell = (value) => String(value).padStart(11);

  const lines = [`${"expected".padEnd(width)}${columns.map(cell).join("")}`];
  for (const label of labels) {
    const matching = rows.filter((row) => row.expected === label);
    if (matching.length === 0) continue;
    const counts = columns.map((column) => matching.filter((row) => row.predicted === column).length);
    lines.push(`${label.padEnd(width)}${counts.map(cell).join("")}`);
  }
  return lines.join("\n");
}

const analysis = loadChordAnalysis();
const rows = [];

if (synthOnly) {
  const sampleRate = 48_000;
  for (const item of SYNTH_CASES) {
    const samples = analysis.syntheticChord(item.midis, sampleRate, 2.2);
    const frames = analysis.analyzeSamples(samples, sampleRate);
    rows.push({ expected: item.expected, file: `synthetic [${item.midis.join(",")}]`, duration: 2.2, strums: 1, ...summarizeFrames(frames) });
  }
} else {
  const recordings = collectRecordings(directory);
  if (recordings.length === 0) {
    console.error(`No recordings found under ${directory}/.`);
    console.error("See samples/chords/README.md for the recording protocol.");
    console.error("Run `npm run audio:chords -- --synth` to check the pipeline first.");
    process.exit(1);
  }

  const browser = await chromium.launch({ channel: "chrome" });
  for (const recording of recordings) {
    const { sampleRate, samples } = await decodeFile(browser, recording.path);
    rows.push({
      expected: recording.expected,
      file: recording.path,
      duration: samples.length / sampleRate,
      strums: analysis.findOnsets(samples, sampleRate).length,
      ...summarizeFrames(analysis.analyzeSamples(samples, sampleRate)),
    });
  }
  await browser.close();
}

const metrics = evaluate(rows);
console.log(`\n${synthOnly ? "Synthetic input (an upper bound, not a measurement of a real guitar)" : `Recordings under ${directory}/`}`);
console.log(`Window ${(analysis.FFT_SIZE / analysis.ANALYSIS_RATE * 1000).toFixed(0)} ms; decide at score >= ${analysis.DECIDE_MIN_SCORE} and margin >= ${analysis.DECIDE_MIN_MARGIN}\n`);
console.log(printMatrix(rows));

if (verbose) {
  console.log("");
  console.table(rows.map((row) => ({
    file: row.file,
    expected: row.expected,
    predicted: row.predicted,
    seconds: row.duration.toFixed(1),
    strums: row.strums,
    frames: row.activeFrames,
    decided: row.decidedFrames,
    mixed: row.mixed ? "yes" : "",
  })));
}

const mixed = rows.filter((row) => row.mixed);
if (mixed.length > 0) {
  console.log("");
  console.log(`${mixed.length} file(s) keep two qualities alive, so they may hold more than one chord:`);
  for (const row of mixed) console.log(`  ${row.file}`);
}

const percent = (value) => `${(value * 100).toFixed(1)}%`;
console.log("");
console.log(`files                 ${metrics.total}`);
console.log(`decided               ${metrics.decided}`);
console.log(`false accept          ${metrics.falseAccept} (${percent(metrics.falseAcceptRate)})  worst case: a wrong chord graded correct`);
console.log(`false reject          ${metrics.falseReject} (${percent(metrics.falseRejectRate)})  a correct chord left ungraded`);
console.log(`negatives accepted    ${metrics.negativeAccepted}  single notes graded as a chord`);
console.log(`accuracy when decided ${percent(metrics.accuracyAmongDecided)}`);

const usable = !synthOnly
  && metrics.decided > 0
  && metrics.falseAcceptRate <= MAX_FALSE_ACCEPT
  && metrics.falseRejectRate <= MAX_FALSE_REJECT;
if (!synthOnly) {
  console.log("");
  if (metrics.decided === 0) {
    console.log("Verdict: nothing was decided, so there is nothing to judge yet.");
  } else if (usable) {
    console.log("Verdict: usable as a self-check, with abstention shown to the player.");
  } else {
    console.log(`Verdict: not usable yet (needs false accept <= ${percent(MAX_FALSE_ACCEPT)} and false reject <= ${percent(MAX_FALSE_REJECT)}).`);
  }
}
