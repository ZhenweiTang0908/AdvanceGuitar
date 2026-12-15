import { readFileSync } from "node:fs";

/**
 * Turns a session exported from the chord check page into the same kind of
 * numbers the offline measurement prints.
 *
 *   npm run audio:session -- chord-session.json
 *
 * Graded events come from the strum drill, so they have a target and can form a
 * confusion matrix. Free-play events only say what was heard, which is still
 * enough to see how often the detector refuses to name a chord.
 */

const QUALITIES = ["major", "minor", "diminished", "augmented"];
const ABSTAIN = "ABSTAIN";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npm run audio:session -- <path to chord-session.json>");
  process.exit(1);
}

const payload = JSON.parse(readFileSync(file, "utf8"));
const entries = Array.isArray(payload.entries) ? payload.entries : [];
const graded = entries.filter((entry) => entry.kind === "graded");
const free = entries.filter((entry) => entry.kind === "heard");
const heard = (entry) => (entry.heard ? entry.heard : ABSTAIN);

function printMatrix(title, rows) {
  const columns = [...QUALITIES, ABSTAIN];
  const width = 14;
  const cell = (value) => String(value).padStart(11);
  console.log(`\n${title}`);
  console.log(`${"expected".padEnd(width)}${columns.map(cell).join("")}`);
  for (const quality of QUALITIES) {
    const matching = rows.filter((row) => row.target === quality);
    if (matching.length === 0) continue;
    const counts = columns.map((column) => matching.filter((row) => heard(row) === column).length);
    console.log(`${quality.padEnd(width)}${counts.map(cell).join("")}`);
  }
}

const percent = (value) => `${(value * 100).toFixed(1)}%`;

if (graded.length > 0) {
  printMatrix(`Graded rounds (${graded.length})`, graded);

  const correct = graded.filter((entry) => entry.heard === entry.target).length;
  const wrong = graded.filter((entry) => entry.heard && entry.heard !== entry.target).length;
  const missed = graded.filter((entry) => !entry.heard).length;

  console.log("");
  console.log(`correct               ${correct} (${percent(correct / graded.length)})`);
  console.log(`wrong quality         ${wrong} (${percent(wrong / graded.length)})  another quality graded correct is the damaging case`);
  console.log(`not named             ${missed} (${percent(missed / graded.length)})  the detector refused to decide`);
} else {
  console.log("\nNo graded rounds in this export.");
}

if (free.length > 0) {
  const counts = new Map();
  for (const entry of free) counts.set(heard(entry), (counts.get(heard(entry)) ?? 0) + 1);
  const named = free.length - (counts.get(ABSTAIN) ?? 0);

  console.log(`\nFree play (${free.length})`);
  for (const quality of [...QUALITIES, ABSTAIN]) {
    const count = counts.get(quality) ?? 0;
    if (count > 0) console.log(`  ${quality.padEnd(11)} ${count}`);
  }
  console.log(`  named ${named} of ${free.length} (${percent(named / free.length)})`);
} else {
  console.log("\nNo free-play events in this export.");
}

if (entries.length === 0) console.log("\nThe export is empty.");
