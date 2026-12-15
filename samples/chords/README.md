# Chord recordings

Real takes used to measure whether a strummed triad's quality can be recognised
reliably enough to grade in the app. The measurement is
`npm run audio:chords`; the analysis lives in `src/audio/chord/chord-analysis.js`.

## Folder layout

One folder per expected answer. The folder is the label; the file name is only
used for reporting, so make it something you recognise (`A-major-01.m4a`).

```
samples/chords/
  major/        *.m4a
  minor/        *.m4a
  diminished/   *.m4a
  augmented/    *.m4a
  negative/     *.m4a
```

`negative/` holds takes that must **not** be graded as a chord: a single plucked
note (especially the open low E), a power chord, a muted or damped strum, speech,
and room noise.

## Recording protocol

- Same guitar, same device and microphone, same distance and room as a real
  practice session. Room and body resonance are part of what is being measured.
- **One chord per file.** Strum it two or three times, with a short gap between
  strums, then stop. Every attack is measured on its own, so a file gives several
  measurements of the same chord.
- A file that drifts into a different chord is not a longer sample, it is a
  labelling mistake. The script reports a file whose strums disagree on quality.
- Do not normalise, compress, or trim the files. The app sees the raw signal.
- Mix the variables that change the spectrum, so the measurement covers them:
  - roots across C, D, E, F, G, A, B, in low and high positions
  - soft, medium, and hard strums
  - pick and fingers
  - open and movable shapes

## How many

| Folder | Files |
|---|---|
| `major/` | 20 |
| `minor/` | 20 |
| `diminished/` | 10 |
| `augmented/` | 10 |
| `negative/` | 10 |

The matrix counts files, not strums, so twenty files per class puts the
resolution at roughly five percent. Fewer is fine for a first look; more only
helps if the first run is near the threshold.

Check the pipeline before recording with `npm run audio:chords -- --synth`.

## Reading the result

`npm run audio:chords -- --verbose` prints one row per file. The two numbers
that decide whether a drill is fair are:

- **false accept** — a wrong chord graded as correct. This teaches the wrong
  thing, so it has to be rare.
- **false reject** — a correct chord left ungraded. The player is told to try
  again, which is annoying but not misleading, so more of it is tolerable.

Everything the analysis refuses to name lands in `ABSTAIN`. In the app that
means "strum again" rather than a verdict, which is why abstention is counted
separately from an error.
