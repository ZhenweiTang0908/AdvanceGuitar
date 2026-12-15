# Audio tools

Scripts that check the pitch and chord detectors against real recordings. The
recordings themselves are **not stored in this repository** (they stay local in
`samples/`, which is ignored by git); the scripts read them from there.

## Pitch detector check

Place three recordings (AAC/m4a, wav, mp3, …) under `samples/`:

| File | Content | Expected result |
|---|---|---|
| `guitar-six-plucks.m4a` | Two low E (6th string), two G (3rd string), two high E (1st string) plucks | `E2 E2 G3 G3 E4 E4` |
| `guitar-notes.m4a` | Five separate plucks across several strings | `G2 G3 A2 A2 E4` |
| `voice.m4a` | Spoken voice | no notes at all |

Then run:

```bash
npm run audio:check
```

The script decodes each file with Chrome (the container is AAC, which the
bundled ffmpeg does not read), replays it through the real AudioWorklet
detector, and mirrors the note decisions from `usePitchCapture`. It fails if a
sample produces a different sequence of notes. The note-decision constants are
read from `src/hooks/usePitchCapture.ts` at runtime, so the check follows the
app instead of duplicating its thresholds.

To inspect one file:

```bash
node scripts/audio/analyze.mjs samples/guitar-notes.m4a
```

If the detector gets a sample wrong, adjust the thresholds in
`src/hooks/usePitchCapture.ts` (or `src/audio/pitch/pitch-worklet.js`) and
re-run the check. Do not edit the recordings to make a check pass.

## Chord detector measurement

The chord measurement lives in `src/audio/chord/chord-analysis.js`. Put the
test takes under `samples/chords/`, one folder per expected answer:

```
samples/chords/
  major/        *.m4a
  minor/        *.m4a
  diminished/   *.m4a
  augmented/    *.m4a
  negative/     *.m4a
```

`negative/` holds takes that must **not** be graded as a chord: a single
plucked note (especially the open low E), a power chord, a muted or damped
strum, speech, and room noise.

### Recording protocol

- Same guitar, same device and microphone, same distance and room as a real
  practice session. Room and body resonance are part of what is being measured.
- **One chord per file.** Strum it two or three times, with a short gap between
  strums, then stop. Every attack is measured on its own, so a file gives
  several measurements of the same chord.
- A file that drifts into a different chord is not a longer sample, it is a
  labelling mistake. The script reports a file whose strums disagree on quality.
- Do not normalise, compress, or trim the files. The app sees the raw signal.
- Mix the variables that change the spectrum, so the measurement covers them:
  - roots across C, D, E, F, G, A, B, in low and high positions
  - soft, medium, and hard strums
  - pick and fingers
  - open and movable shapes

### Running it

```bash
npm run audio:chords                 # measure samples/chords/
npm run audio:chords -- --synth      # same pipeline, synthetic input
npm run audio:chords -- --verbose    # one row per file, with its strums
npm run audio:chords samples/chords/major   # a single folder
```

Check the pipeline before recording with `npm run audio:chords -- --synth`.

### Reading the result

`--verbose` prints one row per file. The two numbers that decide whether a
drill is fair are:

- **false accept** — a wrong chord graded as correct. This teaches the wrong
  thing, so it has to be rare.
- **false reject** — a correct chord left ungraded. The player is told to try
  again, which is annoying but not misleading, so more of it is tolerable.

Everything the analysis refuses to name lands in `ABSTAIN`. In the app that
means "strum again" rather than a verdict, which is why abstention is counted
separately from an error.

## Analysing an app session export

The chord check page can export its session log (`chord-session.json`). Turn
that into the same kind of numbers:

```bash
npm run audio:session -- chord-session.json
```
