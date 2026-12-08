/**
 * Pitch detector that runs on the audio rendering thread.
 *
 * The audio thread cannot import modules from the main bundle, so this file is
 * intentionally self-contained and is loaded as an asset (`?url`) by
 * usePitchCapture. It is plain JavaScript because it must be served verbatim to
 * `audioWorklet.addModule`.
 *
 * Pipeline:
 *   1. Low-pass the input (anti-aliasing) and decimate 48 kHz -> 12 kHz.
 *      Guitar fundamentals live below 1 kHz, so 12 kHz is plenty and keeps the
 *      analysis ~20x cheaper than running at the device rate.
 *   2. Run YIN (cumulative mean normalized difference) over the decimated
 *      window. Unlike plain autocorrelation it does not fall for harmonics.
 *   3. Refine the winning lag with parabolic interpolation so the period is
 *      not limited to whole samples.
 *   4. Post one small frame per hop to the main thread.
 */

const TARGET_RATE = 12000;
const MIN_FREQUENCY = 70;
const MAX_FREQUENCY = 1000;
const WINDOW_SIZE = 512;
const HOP_SIZE = 256;

/** YIN absolute threshold: the first dip below this wins. */
const YIN_THRESHOLD = 0.15;
/** If nothing dips below YIN_THRESHOLD, accept the global minimum below this. */
const YIN_FALLBACK_THRESHOLD = 0.25;
/** 1 - cmnd at the best lag; below this the frame is treated as unpitched. */
const MIN_CLARITY = 0.7;

const MIN_GATE = 0.0035;
const MAX_GATE = 0.015;
const INITIAL_NOISE_FLOOR = 0.0015;
/** While a note is tracked the gate drops, so the decaying tail is not cut off. */
const TRACKING_GATE_RATIO = 0.4;

class PitchProcessor extends AudioWorkletProcessor {
  constructor() {
    super();

    this.decimation = Math.max(1, Math.round(sampleRate / TARGET_RATE));
    this.analysisRate = sampleRate / this.decimation;

    this.minLag = Math.max(2, Math.floor(this.analysisRate / MAX_FREQUENCY));
    this.maxLag = Math.floor(this.analysisRate / MIN_FREQUENCY);
    this.windowSize = WINDOW_SIZE;
    this.hopSize = HOP_SIZE;

    this.buffer = new Float32Array(this.windowSize + this.maxLag);
    this.work = new Float32Array(this.buffer.length);
    this.difference = new Float32Array(this.maxLag + 1);
    this.cmnd = new Float32Array(this.maxLag + 1);
    this.writeIndex = 0;

    this.decimationSum = 0;
    this.decimationCount = 0;

    this.noiseFloor = INITIAL_NOISE_FLOOR;
    this.gate = MIN_GATE;
    this.tracking = false;

    this.configureLowPass(Math.min(5000, this.analysisRate * 0.45));
    this.reset();

    this.port.onmessage = (event) => {
      if (event.data && event.data.type === "reset") this.reset();
    };
  }

  /** RBJ second-order low-pass, direct form II transposed. */
  configureLowPass(cutoff) {
    const w0 = (2 * Math.PI * cutoff) / sampleRate;
    const cos = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Math.SQRT1_2);
    const a0 = 1 + alpha;

    this.b0 = ((1 - cos) / 2) / a0;
    this.b1 = (1 - cos) / a0;
    this.b2 = this.b0;
    this.a1 = (-2 * cos) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  reset() {
    this.writeIndex = 0;
    this.decimationSum = 0;
    this.decimationCount = 0;
    this.z1 = 0;
    this.z2 = 0;
    this.tracking = false;
    this.buffer.fill(0);
  }

  filter(sample) {
    const output = this.b0 * sample + this.z1;
    this.z1 = this.b1 * sample - this.a1 * output + this.z2;
    this.z2 = this.b2 * sample - this.a2 * output;
    return output;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const channel = input[0];
    if (!channel) return true;

    for (let index = 0; index < channel.length; index += 1) {
      this.decimationSum += this.filter(channel[index]);
      this.decimationCount += 1;
      if (this.decimationCount === this.decimation) {
        this.pushSample(this.decimationSum / this.decimation);
        this.decimationSum = 0;
        this.decimationCount = 0;
      }
    }
    return true;
  }

  pushSample(value) {
    this.buffer[this.writeIndex] = value;
    this.writeIndex += 1;
    if (this.writeIndex < this.buffer.length) return;

    this.analyze();
    this.buffer.copyWithin(0, this.hopSize);
    this.writeIndex -= this.hopSize;
  }

  analyze() {
    const total = this.buffer.length;
    const data = this.work;

    let mean = 0;
    for (let index = 0; index < total; index += 1) mean += this.buffer[index];
    mean /= total;

    let energy = 0;
    for (let index = 0; index < total; index += 1) {
      const value = this.buffer[index] - mean;
      data[index] = value;
      energy += value * value;
    }
    const rms = Math.sqrt(energy / total);

    if (rms < (this.tracking ? this.gate * TRACKING_GATE_RATIO : this.gate)) {
      this.tracking = false;
      this.noiseFloor = this.noiseFloor * 0.95 + rms * 0.05;
      this.gate = Math.min(MAX_GATE, Math.max(MIN_GATE, this.noiseFloor * 2));
      this.post(false, 0, 0, rms);
      return;
    }

    const windowSize = this.windowSize;
    const maxLag = this.maxLag;
    const difference = this.difference;

    for (let lag = 1; lag <= maxLag; lag += 1) {
      let sum = 0;
      for (let index = 0; index < windowSize; index += 1) {
        const delta = data[index] - data[index + lag];
        sum += delta * delta;
      }
      difference[lag] = sum;
    }

    const cmnd = this.cmnd;
    let running = 0;
    cmnd[0] = 1;
    for (let lag = 1; lag <= maxLag; lag += 1) {
      running += difference[lag];
      cmnd[lag] = running > 1e-12 ? (difference[lag] * lag) / running : 1;
    }

    // First dip below the threshold wins: it is the shortest period that fits.
    let bestLag = -1;
    for (let candidate = this.minLag; candidate <= maxLag; candidate += 1) {
      if (cmnd[candidate] < YIN_THRESHOLD) {
        bestLag = candidate;
        while (bestLag + 1 <= maxLag && cmnd[bestLag + 1] < cmnd[bestLag]) bestLag += 1;
        break;
      }
    }

    if (bestLag === -1) {
      bestLag = this.minLag;
      for (let candidate = this.minLag + 1; candidate <= maxLag; candidate += 1) {
        if (cmnd[candidate] < cmnd[bestLag]) bestLag = candidate;
      }
      if (cmnd[bestLag] > YIN_FALLBACK_THRESHOLD) {
        this.tracking = false;
        this.post(false, 0, 0, rms);
        return;
      }
    }

    // A weak fundamental can make the half-period dip win the race. When that
    // dip is only mediocre while the one an octave below is excellent, the
    // longer period is the real one.
    if (bestLag * 2 <= maxLag && cmnd[bestLag] > 0.1 && cmnd[bestLag * 2] < 0.05) {
      bestLag *= 2;
      while (bestLag + 1 <= maxLag && cmnd[bestLag + 1] < cmnd[bestLag]) bestLag += 1;
    }

    const before = cmnd[bestLag - 1];
    const peak = cmnd[bestLag];
    const after = bestLag + 1 <= maxLag ? cmnd[bestLag + 1] : peak;
    const curvature = before - 2 * peak + after;

    let offset = 0;
    if (Math.abs(curvature) > 1e-9) {
      offset = (0.5 * (before - after)) / curvature;
      offset = Math.max(-0.5, Math.min(0.5, offset));
    }

    const period = bestLag + offset;
    const frequency = this.analysisRate / period;
    const clarity = 1 - peak;

    if (clarity < MIN_CLARITY || frequency < MIN_FREQUENCY || frequency > MAX_FREQUENCY) {
      this.tracking = false;
      this.post(false, 0, clarity, rms);
      return;
    }

    this.tracking = true;
    this.post(true, frequency, clarity, rms);
  }

  post(voiced, frequency, clarity, rms) {
    this.port.postMessage({ voiced, frequency, clarity, rms });
  }
}

registerProcessor("pitch-worklet", PitchProcessor);
