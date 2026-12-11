import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectBpm, nextBarTime } from './timing.ts';

const SR = 44100;

// Deterministic noise so test runs are repeatable.
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
}

/** Synthetic drums stem: kick on every beat, snare on 2 and 4, hats on off-beats. */
function drumLoop(bpm: number, seconds: number, noiseLevel = 0): Float32Array {
  const out = new Float32Array(Math.floor(SR * seconds));
  const rand = rng(42);
  const beat = 60 / bpm;
  const hit = (t0: number, len: number, fn: (t: number) => number) => {
    const start = Math.floor(t0 * SR);
    for (let i = 0; i < len * SR && start + i < out.length; i++) out[start + i] += fn(i / SR);
  };
  for (let b = 0; b * beat < seconds; b++) {
    const t = b * beat;
    hit(t, 0.25, (x) => Math.sin(2 * Math.PI * 55 * x) * Math.exp(-x * 18)); // kick
    if (b % 2 === 1) hit(t, 0.15, (x) => rand() * 0.5 * Math.exp(-x * 25)); // snare
    hit(t + beat / 2, 0.05, (x) => rand() * 0.2 * Math.exp(-x * 80)); // hat
  }
  if (noiseLevel) for (let i = 0; i < out.length; i++) out[i] += rand() * noiseLevel;
  return out;
}

test('nextBarTime: before start returns start', () => {
  assert.equal(nextBarTime(1, 2, 120), 2);
});

test('nextBarTime: mid-bar rounds up to next bar (120 BPM, 4/4 = 2 s bars)', () => {
  assert.equal(nextBarTime(10.5, 10, 120), 12);
  assert.equal(nextBarTime(13.99, 10, 120), 14);
});

test('nextBarTime: exactly on a bar line returns that bar', () => {
  assert.equal(nextBarTime(14, 10, 120), 14);
});

test('nextBarTime: non-integer BPM stays on the grid after many bars', () => {
  const bar = (60 / 124.5) * 4;
  const t = nextBarTime(5 + bar * 100 + 0.001, 5, 124.5);
  assert.ok(Math.abs(t - (5 + bar * 101)) < 1e-9);
});

for (const bpm of [90, 120, 124, 124.5, 128, 140, 150]) {
  test(`detectBpm: ${bpm} BPM drum loop within 0.05`, () => {
    const got = detectBpm(drumLoop(bpm, 30), SR);
    assert.ok(got !== null && Math.abs(got - bpm) <= 0.05, `expected ${bpm}, got ${got}`);
  });
}

test('detectBpm: still works with background noise', () => {
  const got = detectBpm(drumLoop(126, 30, 0.05), SR);
  assert.ok(got !== null && Math.abs(got - 126) <= 0.05, `got ${got}`);
});

test('detectBpm: silence returns null', () => {
  assert.equal(detectBpm(new Float32Array(SR * 10), SR), null);
});
