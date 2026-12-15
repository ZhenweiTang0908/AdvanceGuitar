/**
 * Harmonic-aware chord analysis, used to measure how reliably a triad's quality
 * can be recognised from a real guitar recording.
 *
 * This file is deliberately self-contained and dependency free: it has no
 * imports and touches no host objects, so the same source can later be loaded
 * into an AudioWorklet (like pitch-worklet.js) or evaluated on its own by the
 * measurement script and the unit tests. Everything it needs is exported on the
 * `ChordAnalysis` object at the bottom.
 *
 * Pipeline
 *   1. Band-limit and decimate to 12 kHz. Chords need the low partials, not a
 *      high sample rate.
 *   2. FFT an 8192-sample window (683 ms, 1.46 Hz bins). The long window is on
 *      purpose: one semitone at E2 is only 4.9 Hz apart, and 683 ms is what buys
 *      enough resolution to separate the low strings at all.
 *   3. Compress and turn the spectrum into a per-semitone salience curve.
 *   4. Select notes one at a time, cancelling the harmonics each note explains.
 *      This is what stops the fifth partial of a lone low E (a G#) from posing
 *      as the major third of an E chord.
 *   5. Score the selected pitch classes against all twelve roots of the four
 *      triad qualities, and only decide when the winner is clearly ahead.
 *
 * All constants are module scoped so the measurement script and the tests read
 * the same numbers the app would.
 */

const ANALYSIS_RATE = 12000;
/**
 * 4096 samples at 12 kHz is a 341 ms window: enough to separate the low strings
 * of a guitar chord, and the largest single term in how long a strum takes to be
 * named. 8192 doubled the accuracy of nothing that mattered and added 341 ms of
 * latency on top of everything else.
 */
const FFT_SIZE = 4096;
/**
 * A 21 ms hop: the window is what costs latency, but the hop decides how fast
 * the readout can react and how many frames a decaying strum yields.
 */
const HOP_SIZE = 256;

/** Semitone salience is resolved across this range: C2 to E6. */
const MIN_MIDI = 36;
const MAX_MIDI = 88;

/** A guitar chord is at most six strings. */
const MAX_SELECTED_NOTES = 6;
/** Harmonics considered when cancelling a selected note. */
const HARMONIC_LIMIT = 10;
/** Amplitude of harmonic h relative to the fundamental, in the compressed domain. */
const HARMONIC_DECAY = 0.7;
/** How much of the predicted harmonic level is actually removed. */
const CANCELLATION = 0.85;
/**
 * Compression applied to the magnitude spectrum before the salience curve is
 * built. It tames the fundamental-to-partial dynamic range so quiet partials
 * are not ignored, but it also lifts spectral leakage: at 0.5 the sidelobes of a
 * strong low string become selectable as phantom semitone neighbours, which
 * flattens every chord template and destroys the margin. 0.8 keeps a real
 * partial at -20 dB usable while a -40 dB sidelobe stays under the floor.
 */
const MAGNITUDE_EXPONENT = 0.8;

/** A note must reach this fraction of the loudest note to count as a chord tone. */
const SELECTION_FLOOR = 0.12;

/** Below this RMS a frame is treated as silence. */
const ENERGY_GATE = 0.006;

/** Fraction of the selected energy that must fall inside the winning template. */
const DECIDE_MIN_SCORE = 0.72;
/** How far the winning quality must lead the runner-up quality. */
const DECIDE_MIN_MARGIN = 0.12;
/** A single note cannot define a triad. */
const DECIDE_MIN_NOTES = 2;

const QUALITIES = [
  { name: "major", offsets: [0, 4, 7] },
  { name: "minor", offsets: [0, 3, 7] },
  { name: "diminished", offsets: [0, 3, 6] },
  { name: "augmented", offsets: [0, 4, 8] },
];

/**
 * Onset detection, used for reporting how many strums a take holds.
 *
 * Frames are 30 ms long so a whole period of the low strings fits inside one: a
 * shorter window makes the level itself ripple with the waveform's phase, which
 * reads as an attack on every decay. An attack is then recognised as a step in
 * the average level over 300 ms, not as a peak: the crest of a beat between two
 * detuned strings leaves the average unchanged, a strum raises it.
 */
const ONSET_WINDOW_SECONDS = 0.03;
const ONSET_HOP_SECONDS = 0.01;
/** Level is compared over this many frames either side of a candidate. */
const ONSET_COMPARE_FRAMES = 30;
const ONSET_STEP_RATIO = 2;
const ONSET_FLOOR = 0.12;
const ONSET_REFRACTORY_SECONDS = 0.5;

/**
 * The streaming attack detector. It works on the analysis hops rather than on
 * 10 ms frames, so it only needs to answer one question: did a new strum just
 * start? Every evaluation is anchored to that answer, which is what stops the
 * window of one strum from being judged as if it were the next one, and what
 * lets a fast run of strums be counted instead of blurred together.
 */
const STREAM_BASELINE_HOPS = 10;
const STREAM_RISE = 2;
const STREAM_STEP = 1.35;
const STREAM_FLOOR = 0.12;
const STREAM_MIN_LEVEL = 0.002;
/** Two strums cannot arrive closer than this; it also stops one strum double-firing. */
const STREAM_REFRACTORY_HOPS = 5;

function midiToFrequency(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** RBJ second-order low-pass, direct form II transposed. */
function makeLowPass(cutoff, sampleRate) {
  const w0 = (2 * Math.PI * cutoff) / sampleRate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * Math.SQRT1_2);
  const a0 = 1 + alpha;
  const b0 = ((1 - cos) / 2) / a0;
  const b1 = (1 - cos) / a0;
  const b2 = b0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  let z1 = 0;
  let z2 = 0;
  return (sample) => {
    const output = b0 * sample + z1;
    z1 = b1 * sample - a1 * output + z2;
    z2 = b2 * sample - a2 * output;
    return output;
  };
}

/** One-pole high-pass: keeps hand noise and rumble out of the low chord tones. */
function makeHighPass(cutoff, sampleRate) {
  const rc = 1 / (2 * Math.PI * cutoff);
  const dt = 1 / sampleRate;
  const alpha = rc / (rc + dt);
  let previousInput = 0;
  let previousOutput = 0;
  return (sample) => {
    const output = alpha * (previousOutput + sample - previousInput);
    previousInput = sample;
    previousOutput = output;
    return output;
  };
}

function buildHann(size) {
  const window = new Float64Array(size);
  for (let index = 0; index < size; index += 1) {
    window[index] = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / size);
  }
  return window;
}

function buildFftTables(size) {
  const bits = Math.round(Math.log2(size));
  const reversed = new Uint32Array(size);
  for (let index = 0; index < size; index += 1) {
    let value = 0;
    for (let bit = 0; bit < bits; bit += 1) value |= ((index >> bit) & 1) << (bits - 1 - bit);
    reversed[index] = value;
  }
  const cos = new Float64Array(size / 2);
  const sin = new Float64Array(size / 2);
  for (let index = 0; index < size / 2; index += 1) {
    cos[index] = Math.cos((2 * Math.PI * index) / size);
    sin[index] = Math.sin((2 * Math.PI * index) / size);
  }
  return { reversed, cos, sin };
}

/** In-place iterative radix-2 FFT over the real and imaginary parts. */
function transform(real, imaginary, tables, size) {
  const { reversed, cos, sin } = tables;
  for (let index = 0; index < size; index += 1) {
    const target = reversed[index];
    if (target > index) {
      const realValue = real[index];
      real[index] = real[target];
      real[target] = realValue;
      const imaginaryValue = imaginary[index];
      imaginary[index] = imaginary[target];
      imaginary[target] = imaginaryValue;
    }
  }

  for (let length = 2; length <= size; length <<= 1) {
    const half = length >> 1;
    const step = size / length;
    for (let start = 0; start < size; start += length) {
      for (let offset = 0; offset < half; offset += 1) {
        const tableIndex = offset * step;
        const wr = cos[tableIndex];
        const wi = -sin[tableIndex];
        const a = start + offset;
        const b = a + half;
        const tr = real[b] * wr - imaginary[b] * wi;
        const ti = real[b] * wi + imaginary[b] * wr;
        real[b] = real[a] - tr;
        imaginary[b] = imaginary[a] - ti;
        real[a] += tr;
        imaginary[a] += ti;
      }
    }
  }
}

/**
 * Turns the compressed power spectrum into one salience value per semitone.
 * Half a semitone is the limit at which neighbouring notes stop bleeding into
 * each other; the width is widened at the bottom where bins are scarce.
 */
function buildSalience(magnitudes, binHz) {
  const salience = new Float64Array(MAX_MIDI + 1);
  for (let midi = MIN_MIDI; midi <= MAX_MIDI; midi += 1) {
    const frequency = midiToFrequency(midi);
    const center = frequency / binHz;
    const halfWidthHz = frequency * 0.0293;
    const halfWidthBins = Math.max(1.5, halfWidthHz / binHz);
    const from = Math.max(1, Math.floor(center - halfWidthBins));
    const to = Math.min(magnitudes.length - 1, Math.ceil(center + halfWidthBins));

    let weighted = 0;
    let weights = 0;
    for (let bin = from; bin <= to; bin += 1) {
      const distance = Math.abs(bin - center) / halfWidthBins;
      if (distance >= 1) continue;
      const weight = 1 - distance;
      weighted += weight * magnitudes[bin];
      weights += weight;
    }
    salience[midi] = weights > 0 ? weighted / weights : 0;
  }
  return salience;
}

/**
 * Picks notes greedily, removing the harmonics each pick explains. A real chord
 * tone survives the removal; a partial that only appeared because a lower
 * string rang does not.
 */
function selectNotes(salience) {
  let peak = 0;
  for (let midi = MIN_MIDI; midi <= MAX_MIDI; midi += 1) peak = Math.max(peak, salience[midi]);
  if (!(peak > 0)) return [];

  const residual = Float64Array.from(salience);
  const used = new Uint8Array(MAX_MIDI + 1);
  const notes = [];

  for (let pick = 0; pick < MAX_SELECTED_NOTES; pick += 1) {
    let best = -1;
    let bestValue = 0;
    for (let midi = MIN_MIDI; midi <= MAX_MIDI; midi += 1) {
      if (used[midi]) continue;
      if (residual[midi] > bestValue) {
        bestValue = residual[midi];
        best = midi;
      }
    }
    if (best < 0 || bestValue < SELECTION_FLOOR * peak) break;

    used[best] = 1;
    notes.push({ midi: best, strength: bestValue / peak });
    residual[best] = 0;

    for (let harmonic = 2; harmonic <= HARMONIC_LIMIT; harmonic += 1) {
      const target = best + Math.round(12 * Math.log2(harmonic));
      if (target > MAX_MIDI) break;
      const predicted = CANCELLATION * Math.pow(harmonic, -HARMONIC_DECAY) * bestValue;
      residual[target] = Math.max(0, residual[target] - predicted);
    }
  }

  return notes;
}

/** Scores the selected pitch classes against every root of every triad quality. */
function classifyNotes(notes) {
  const strength = new Float64Array(12);
  let total = 0;
  for (const note of notes) {
    strength[((note.midi % 12) + 12) % 12] += note.strength;
    total += note.strength;
  }
  let strongest = 0;
  for (let index = 0; index < 12; index += 1) strongest = Math.max(strongest, strength[index]);
  if (strongest <= 0) return { quality: null, rootPitchClass: null, score: 0, margin: 0, outside: 1, pitchClasses: [] };


  const bestByQuality = new Map();
  for (const quality of QUALITIES) {
    for (let root = 0; root < 12; root += 1) {
      let inside = 0;
      for (const offset of quality.offsets) inside += strength[(root + offset) % 12];
      const score = total > 0 ? inside / total : 0;

      const current = bestByQuality.get(quality.name);
      if (!current || score > current.score) {
        bestByQuality.set(quality.name, { quality: quality.name, rootPitchClass: root, score });
      }
    }
  }

  const ordered = [...bestByQuality.values()].sort((left, right) => right.score - left.score);
  const best = ordered[0];
  const runnerUp = ordered[1];
  const margin = best && runnerUp ? best.score - runnerUp.score : 0;

  return {
    quality: best ? best.quality : null,
    rootPitchClass: best ? best.rootPitchClass : null,
    score: best ? best.score : 0,
    margin,
    outside: total > 0 ? 1 - (best ? best.score : 0) : 1,
    pitchClasses: notes.map((note) => ((note.midi % 12) + 12) % 12),
  };
}

function decide(notes, classification) {
  const decided = notes.length >= DECIDE_MIN_NOTES
    && classification.score >= DECIDE_MIN_SCORE
    && classification.margin >= DECIDE_MIN_MARGIN;
  return { decided, ...classification };
}

/**
 * Runs the whole pipeline over a mono recording and returns one result per
 * analysis hop. Inactive frames are reported too, so callers can tell silence
 * from a chord they could not name.
 */
/**
 * The streaming form of the pipeline. Feed it input samples one at a time and
 * it returns a frame result whenever one is ready, or null in between. The
 * offline runner and the audio worklet both go through this, so the thing the
 * app hears and the thing the measurements describe are the same code.
 */
function createAnalyzer(sampleRate, options = {}) {
  const analysisRate = Math.min(ANALYSIS_RATE, sampleRate);
  const decimation = Math.max(1, Math.round(sampleRate / analysisRate));
  const rate = sampleRate / decimation;
  const binHz = rate / FFT_SIZE;
  const gate = options.energyGate ?? ENERGY_GATE;

  const highPass = makeHighPass(55, sampleRate);
  const lowPass = makeLowPass(Math.min(5000, rate * 0.45), sampleRate);
  const hann = buildHann(FFT_SIZE);
  const tables = buildFftTables(FFT_SIZE);

  const buffer = new Float32Array(FFT_SIZE);
  const real = new Float64Array(FFT_SIZE);
  const imaginary = new Float64Array(FFT_SIZE);
  const magnitudes = new Float64Array(FFT_SIZE / 2);

  let writeIndex = 0;
  let decimationSum = 0;
  let decimationCount = 0;

  // Streaming attack tracker: every evaluation is anchored to the last attack.
  let written = 0;
  let hopSamples = 0;
  let hopEnergy = 0;
  let previousHop = 0;
  let peakHop = 0;
  let attackAt = Number.NEGATIVE_INFINITY;
  const hopHistory = [];

  const windowSamples = FFT_SIZE;

  return {
    analysisRate: rate,
    frameSize: FFT_SIZE,
    hopSize: HOP_SIZE,
    windowMs: (windowSamples / rate) * 1000,
    /** Drop whatever is buffered; used when playback has to be ignored. */
    reset() {
      buffer.fill(0);
      writeIndex = 0;
      decimationSum = 0;
      decimationCount = 0;
      written = 0;
      hopSamples = 0;
      hopEnergy = 0;
      previousHop = 0;
      peakHop = 0;
      attackAt = Number.NEGATIVE_INFINITY;
      hopHistory.length = 0;
    },
    push(sample) {
      decimationSum += lowPass(highPass(sample));
      decimationCount += 1;
      if (decimationCount < decimation) return null;

      const value = decimationSum / decimation;
      decimationSum = 0;
      decimationCount = 0;
      buffer[writeIndex] = value;
      writeIndex += 1;
      written += 1;

      hopEnergy += value * value;
      hopSamples += 1;
      if (hopSamples === HOP_SIZE) {
        trackAttack(Math.sqrt(hopEnergy / HOP_SIZE));
        hopEnergy = 0;
        hopSamples = 0;
      }

      if (writeIndex < FFT_SIZE) return null;

      const fresh = written - windowSamples >= attackAt;
      const result = analyzeFrame(buffer);
      result.fresh = fresh;
      result.windowMs = (windowSamples / rate) * 1000;
      buffer.copyWithin(0, HOP_SIZE);
      writeIndex -= HOP_SIZE;
      return result;
    },
  };

  function trackAttack(hopRms) {
    const baseline = hopHistory.length > 0 ? Math.min(...hopHistory) : 0;
    peakHop = Math.max(hopRms, peakHop * 0.98);

    const loud = hopRms > STREAM_MIN_LEVEL && hopRms > peakHop * STREAM_FLOOR;
    const step = hopRms > previousHop * STREAM_STEP && hopRms > baseline * STREAM_RISE;
    if (loud && step && written - attackAt > STREAM_REFRACTORY_HOPS * HOP_SIZE) {
      attackAt = written - HOP_SIZE;
    }

    previousHop = hopRms;
    hopHistory.push(hopRms);
    if (hopHistory.length > STREAM_BASELINE_HOPS) hopHistory.shift();
  }

  function analyzeFrame(frame) {
    let energy = 0;
    let mean = 0;
    for (let index = 0; index < FFT_SIZE; index += 1) mean += frame[index];
    mean /= FFT_SIZE;
    for (let index = 0; index < FFT_SIZE; index += 1) {
      const value = frame[index] - mean;
      energy += value * value;
    }
    const rms = Math.sqrt(energy / FFT_SIZE);
    if (rms < gate) return { active: false, rms };

    for (let index = 0; index < FFT_SIZE; index += 1) {
      real[index] = (frame[index] - mean) * hann[index];
      imaginary[index] = 0;
    }
    transform(real, imaginary, tables, FFT_SIZE);
    for (let bin = 0; bin < FFT_SIZE / 2; bin += 1) {
      magnitudes[bin] = Math.sqrt(real[bin] * real[bin] + imaginary[bin] * imaginary[bin]);
    }

    // Compression tames the huge fundamental-to-partial dynamic range without
    // dropping the harmonic structure the cancellation relies on.
    for (let bin = 0; bin < FFT_SIZE / 2; bin += 1) magnitudes[bin] = Math.pow(magnitudes[bin], MAGNITUDE_EXPONENT);

    const notes = selectNotes(buildSalience(magnitudes, binHz));
    const classification = classifyNotes(notes);
    return { active: true, rms, notes, ...decide(notes, classification) };
  }
}

/** Offline form: the same pipeline, run over a whole recording. */
function analyzeSamples(samples, sampleRate, options = {}) {
  const analyzer = createAnalyzer(sampleRate, options);
  const results = [];
  for (let index = 0; index < samples.length; index += 1) {
    const frame = analyzer.push(samples[index]);
    if (frame) results.push(frame);
  }
  return results;
}

/** Attack times in seconds; used for reporting how many strums a take holds. */
function findOnsets(samples, sampleRate) {
  const window = Math.max(1, Math.floor(sampleRate * ONSET_WINDOW_SECONDS));
  const hop = Math.max(1, Math.floor(sampleRate * ONSET_HOP_SECONDS));
  const envelope = [];
  for (let start = 0; start + window <= samples.length; start += hop) {
    let sum = 0;
    for (let index = 0; index < window; index += 1) sum += samples[start + index] * samples[start + index];
    envelope.push(Math.sqrt(sum / window));
  }

  const peak = envelope.reduce((loudest, value) => Math.max(loudest, value), 0);
  if (!(peak > 0)) return [];

  const average = (from, to) => {
    let sum = 0;
    for (let index = from; index < to; index += 1) sum += envelope[index];
    return sum / (to - from);
  };

  const onsets = [];
  for (let index = ONSET_COMPARE_FRAMES; index < envelope.length; index += 1) {
    const ahead = Math.min(envelope.length, index + ONSET_COMPARE_FRAMES);
    const after = average(index, ahead);
    if (after < peak * ONSET_FLOOR) continue;

    const before = average(index - ONSET_COMPARE_FRAMES, index);
    if (!(after > before * ONSET_STEP_RATIO)) continue;

    // The window looks ahead, so the step is detected slightly before the
    // attack itself. Report the steepest rise inside the window instead.
    let attack = index;
    let steepest = -Infinity;
    for (let probe = index; probe < ahead; probe += 1) {
      const rise = envelope[probe] - envelope[probe - 1];
      if (rise > steepest) {
        steepest = rise;
        attack = probe;
      }
    }

    const time = (attack * hop) / sampleRate;
    if (onsets.length > 0 && time - onsets[onsets.length - 1] < ONSET_REFRACTORY_SECONDS) continue;
    onsets.push(time);
  }
  return onsets;
}

/**
 * Synthesises a plucked chord. It exists so the pipeline can be checked end to
 * end without a recording; it is not a model of a real guitar, and its results
 * are an upper bound on accuracy, never a substitute for real takes.
 */
function syntheticChord(midis, sampleRate, seconds, options = {}) {
  const length = Math.floor(sampleRate * seconds);
  const samples = new Float32Array(length);
  const partials = options.partials ?? 10;
  const decay = options.decay ?? 1.4;
  const inharmonicity = options.inharmonicity ?? 1e-4;
  const amplitude = options.amplitude ?? 0.12;

  for (const midi of midis) {
    const fundamental = midiToFrequency(midi);
    for (let order = 1; order <= partials; order += 1) {
      const frequency = fundamental * order * Math.sqrt(1 + inharmonicity * order * order);
      if (frequency > sampleRate * 0.45) break;
      const gain = amplitude * Math.pow(order, -decay);
      const phase = (midi * 7 + order) * 0.37;
      for (let index = 0; index < length; index += 1) {
        const time = index / sampleRate;
        const envelope = Math.exp(-1.4 * time);
        samples[index] += gain * envelope * Math.sin(2 * Math.PI * frequency * time + phase);
      }
    }
  }

  return samples;
}

/**
 * The measurement script and the tests evaluate this file and read this binding
 * out of the result, so nothing here imports it.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const ChordAnalysis = {
  ANALYSIS_RATE,
  FFT_SIZE,
  HOP_SIZE,
  MIN_MIDI,
  MAX_MIDI,
  SELECTION_FLOOR,
  ENERGY_GATE,
  DECIDE_MIN_SCORE,
  DECIDE_MIN_MARGIN,
  DECIDE_MIN_NOTES,
  QUALITIES,
  midiToFrequency,
  selectNotes,
  classifyNotes,
  decide,
  createAnalyzer,
  analyzeSamples,
  findOnsets,
  syntheticChord,
};

/**
 * The worklet wrapper. `registerProcessor` only exists inside an
 * AudioWorkletGlobalScope, so evaluating this file anywhere else stops here.
 */
if (typeof registerProcessor === "function" && typeof AudioWorkletProcessor === "function") {
  class ChordProcessor extends AudioWorkletProcessor {
    constructor() {
      super();
      this.analyzer = createAnalyzer(sampleRate);
      this.port.onmessage = (event) => {
        if (event.data && event.data.type === "reset") this.analyzer.reset();
      };
    }

    process(inputs) {
      const input = inputs[0];
      const channel = input && input[0];
      if (!channel) return true;

      for (let index = 0; index < channel.length; index += 1) {
        const frame = this.analyzer.push(channel[index]);
        if (frame) this.port.postMessage(frame);
      }
      return true;
    }
  }

  registerProcessor("chord-worklet", ChordProcessor);
}
