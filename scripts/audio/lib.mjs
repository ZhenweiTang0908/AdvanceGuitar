import { readFileSync } from "node:fs";

/**
 * Shared helpers for the audio regression checks.
 *
 * The pitch detector runs inside an AudioWorklet, so the check loads the same
 * worklet source the app ships and replays recorded audio through it. The note
 * decision constants are read from the hook itself so the check cannot drift
 * away from the app.
 */

const WORKLET_PATH = "src/audio/pitch/pitch-worklet.js";
const HOOK_PATH = "src/hooks/usePitchCapture.ts";

function readConstant(source, name) {
  const match = new RegExp(`const ${name} = ([\\d_.]+);`).exec(source);
  if (!match) throw new Error(`Could not find ${name} in ${HOOK_PATH}`);
  return Number(match[1].replaceAll("_", ""));
}

export function readHookSettings() {
  const source = readFileSync(HOOK_PATH, "utf8");
  return {
    stableFrames: readConstant(source, "STABLE_FRAMES"),
    stableCents: readConstant(source, "STABLE_CENTS"),
    clearAfterSilentFrames: readConstant(source, "CLEAR_AFTER_SILENT_FRAMES"),
    rearmTimeoutMs: readConstant(source, "REARM_TIMEOUT_MS"),
    pluckRiseRatio: readConstant(source, "PLUCK_RISE_RATIO"),
    rearmDropRatio: readConstant(source, "REARM_DROP_RATIO"),
    rearmRiseGraceMs: readConstant(source, "REARM_RISE_GRACE_MS"),
  };
}

/** Decodes any container Chrome understands (m4a, wav, mp3, ...) to mono PCM. */
export async function decodeFile(browser, file) {
  const b64 = readFileSync(file).toString("base64");
  const page = await browser.newPage();
  await page.goto("about:blank");
  const result = await page.evaluate(async (payload) => {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);

    const context = new AudioContext();
    const audio = await context.decodeAudioData(bytes.buffer);
    const mono = new Float32Array(audio.length);
    for (let channel = 0; channel < audio.numberOfChannels; channel += 1) {
      const data = audio.getChannelData(channel);
      for (let index = 0; index < data.length; index += 1) mono[index] += data[index] / audio.numberOfChannels;
    }

    const pcm = new Int16Array(mono.length);
    for (let index = 0; index < mono.length; index += 1) {
      pcm[index] = Math.max(-1, Math.min(1, mono[index])) * 32767;
    }
    const view = new Uint8Array(pcm.buffer);
    let text = "";
    const chunk = 0x8000;
    for (let index = 0; index < view.length; index += chunk) {
      text += String.fromCharCode.apply(null, view.subarray(index, index + chunk));
    }
    return { sampleRate: audio.sampleRate, duration: audio.duration, b64: btoa(text) };
  }, b64);
  await page.close();

  const buffer = Buffer.from(result.b64, "base64");
  const pcm = new Int16Array(buffer.buffer, buffer.byteOffset, buffer.length / 2);
  return {
    sampleRate: result.sampleRate,
    duration: result.duration,
    samples: Float32Array.from(pcm, (value) => value / 32768),
  };
}

export function runWorklet(samples, sampleRate) {
  const source = readFileSync(WORKLET_PATH, "utf8");
  const frames = [];
  let Registered;
  class Stub {
    port = { postMessage: (message) => frames.push(message) };
  }
  new Function("AudioWorkletProcessor", "registerProcessor", "sampleRate", source)(
    Stub, (_name, constructor) => { Registered = constructor; }, sampleRate,
  );
  const processor = new Registered();
  for (let offset = 0; offset + 128 <= samples.length; offset += 128) {
    processor.process([[samples.subarray(offset, offset + 128)]]);
  }
  return frames;
}

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function noteName(frequency) {
  const midi = Math.round(69 + 12 * Math.log2(frequency / 440));
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

/** Pluck positions from the level envelope; used to group emits per note. */
export function detectOnsets(samples, sampleRate) {
  const window = Math.floor(sampleRate * 0.01);
  const envelope = [];
  for (let start = 0; start + window <= samples.length; start += window) {
    let sum = 0;
    for (let index = 0; index < window; index += 1) sum += samples[start + index] ** 2;
    envelope.push(Math.sqrt(sum / window));
  }
  const onsets = [];
  for (let index = 1; index < envelope.length; index += 1) {
    const time = index * 0.01;
    const rising = envelope[index] > 0.015 && envelope[index] > envelope[index - 1] * 2.2;
    if (rising && (onsets.length === 0 || time - onsets[onsets.length - 1] > 0.3)) onsets.push(time);
  }
  return onsets;
}

/** Mirrors the note decisions made by usePitchCapture. */
export function simulateNotes(frames, sampleRate) {
  const settings = readHookSettings();
  const hopMs = (256 / (sampleRate / Math.max(1, Math.round(sampleRate / 12000)))) * 1000;

  let rearmPending = false;
  let rearmAt = 0;
  let rearmPeak = 0;
  let rearmDropped = false;
  let candidate = null;
  let candidateFrames = 0;
  let stable = false;
  let lastRms = 0;
  let silent = 0;
  const emits = [];

  frames.forEach((frame, index) => {
    const now = index * hopMs;
    if (!frame.voiced) {
      silent += 1;
      candidate = null;
      candidateFrames = 0;
      if (silent === settings.clearAfterSilentFrames) {
        stable = false;
        rearmPending = false;
      }
      return;
    }
    silent = 0;
    const rms = frame.rms;

    if (rearmPending) {
      const elapsed = now - rearmAt;
      if (elapsed >= settings.rearmTimeoutMs) {
        rearmPending = false;
      } else {
        if (rms > rearmPeak) rearmPeak = rms;
        if (rms < rearmPeak * settings.rearmDropRatio) rearmDropped = true;
        const rose = rms > lastRms * settings.pluckRiseRatio;
        if (rose && (rearmDropped || elapsed > settings.rearmRiseGraceMs)) rearmPending = false;
      }
    }
    lastRms = rms;

    if (!candidate || Math.abs(1200 * Math.log2(frame.frequency / candidate)) > settings.stableCents) {
      candidate = frame.frequency;
      candidateFrames = 1;
      stable = false;
    } else {
      candidateFrames += 1;
      if (!stable && candidateFrames >= settings.stableFrames) {
        if (rearmPending) return;
        stable = true;
        emits.push({ at: now, frequency: frame.frequency, note: noteName(frame.frequency) });
        rearmPending = true;
        rearmAt = now;
        rearmPeak = rms;
        rearmDropped = false;
        stable = false;
        candidate = null;
        candidateFrames = 0;
      }
    }
  });

  return emits;
}
