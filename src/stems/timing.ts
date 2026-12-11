// Pure timing helpers for the Stem Stack page. No Web Audio here, so they can be unit-tested in Node.

/**
 * Time (in the same clock as `now` and `startTime`) of the next bar line at or after `now`.
 * Assumes the song's first downbeat is at `startTime`.
 */
export function nextBarTime(now: number, startTime: number, bpm: number, beatsPerBar = 4): number {
  if (now <= startTime) return startTime;
  const barLen = (60 / bpm) * beatsPerBar;
  const bars = Math.ceil((now - startTime) / barLen - 1e-9);
  return startTime + bars * barLen;
}

const HOP = 128; // ~2.9 ms at 44.1 kHz
const MIN_BPM = 60;
const MAX_BPM = 200;

/** Onset strength: positive change in log energy per hop. */
function onsetEnvelope(samples: Float32Array): Float32Array {
  const frames = Math.floor(samples.length / HOP);
  const env = new Float32Array(frames);
  let prev = 0;
  for (let f = 0; f < frames; f++) {
    let e = 0;
    for (let i = f * HOP; i < (f + 1) * HOP; i++) e += samples[i] * samples[i];
    const logE = Math.log(1e-10 + e);
    env[f] = f === 0 ? 0 : Math.max(0, logE - prev);
    prev = logE;
  }
  return env;
}

/** Sum of the envelope's autocorrelation at the given multiples of lag (fractional lags interpolated). */
function combScore(env: Float32Array, lag: number, multiples: number[]): number {
  let score = 0;
  for (const k of multiples) {
    const l = lag * k;
    const lo = Math.floor(l);
    const frac = l - lo;
    let a = 0;
    let b = 0;
    for (let i = 0; i + lo + 1 < env.length; i++) {
      a += env[i] * env[i + lo];
      b += env[i] * env[i + lo + 1];
    }
    score += a * (1 - frac) + b * frac;
  }
  return score;
}

/**
 * Estimate tempo of mono audio. Works best on a drums stem.
 * Returns BPM rounded to 0.01, or null if no clear beat is found.
 * Octave choice: prefers tempos near 120 (a 70 BPM track may read as 140).
 */
export function detectBpm(samples: Float32Array, sampleRate: number, maxSeconds = 60): number | null {
  const clip = samples.subarray(0, Math.min(samples.length, Math.floor(maxSeconds * sampleRate)));
  const env = onsetEnvelope(clip);
  const fps = sampleRate / HOP;
  const bpmToLag = (bpm: number) => (60 * fps) / bpm;
  if (env.length < bpmToLag(MIN_BPM) * 5) return null;

  // Coarse pass: integer lags, weighted toward ~120 BPM to pick a sensible octave.
  let bestLag = 0;
  let bestScore = 0;
  for (let lag = Math.ceil(bpmToLag(MAX_BPM)); lag <= Math.floor(bpmToLag(MIN_BPM)); lag++) {
    const bpm = (60 * fps) / lag;
    const prior = Math.exp(-0.5 * Math.log2(bpm / 120) ** 2 / 0.5 ** 2);
    const s = combScore(env, lag, [1]) * prior;
    if (s > bestScore) {
      bestScore = s;
      bestLag = lag;
    }
  }
  if (bestScore <= 0) return null;

  // Fine pass: 0.01 BPM steps within +/-2% of the coarse estimate. Long multiples of the
  // beat period shrink the error from frame quantization.
  const coarse = (60 * fps) / bestLag;
  let bestBpm = coarse;
  let fineScore = -Infinity;
  for (let bpm = coarse * 0.98; bpm <= coarse * 1.02; bpm += 0.01) {
    const s = combScore(env, bpmToLag(bpm), [1, 2, 4, 8, 16, 32]);
    if (s > fineScore) {
      fineScore = s;
      bestBpm = bpm;
    }
  }
  return Math.round(bestBpm * 100) / 100;
}
