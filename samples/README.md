# Audio samples

Real recordings used to check the pitch detector against material it was tuned
with. They are the source of truth for "does one pluck produce exactly one
note?" and "is speech ignored?".

| File | Content | Expected result |
|---|---|---|
| `guitar-six-plucks.m4a` | Two low E (6th string), two G (3rd string), two high E (1st string) plucks | `E2 E2 G3 G3 E4 E4` |
| `guitar-notes.m4a` | Five separate plucks across several strings | `G2 G3 A2 A2 E4` |
| `voice.m4a` | Spoken voice | no notes at all |

## Running the check

```bash
npm run audio:check
```

The script decodes each file with Chrome (the container is AAC, which the
bundled ffmpeg does not read), replays it through the real AudioWorklet
detector, and mirrors the note decisions from `usePitchCapture`. It fails if a
sample produces a different sequence of notes.

The note-decision constants are read from `src/hooks/usePitchCapture.ts` at
runtime, so the check follows the app instead of duplicating its thresholds.

## Inspecting a single file

```bash
node scripts/audio/analyze.mjs samples/guitar-notes.m4a
```

## If a sample fails

1. Run `analyze.mjs` on the failing file and look at the note timeline.
2. Compare against the expected list above.
3. If the detector is wrong, adjust the thresholds in
   `src/hooks/usePitchCapture.ts` (or `src/audio/pitch/pitch-worklet.js`) and
   re-run `npm run audio:check`.

Do not edit the recordings to make a check pass: they are the reference.
