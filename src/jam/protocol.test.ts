import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packAudio, unpackAudio } from './protocol';

test('audio packets keep run, song position and samples', () => {
  const samples = Float32Array.from({ length: 960 }, (_, i) => Math.sin(i / 7) * 0.8);
  const got = unpackAudio(packAudio(3, 123456, samples));
  assert.equal(got.run, 3);
  assert.equal(got.index, 123456);
  got.samples.forEach((v, i) => assert.ok(Math.abs(v - samples[i]) < 1 / 32767));
});

test('negative positions survive and loud samples clip instead of wrapping', () => {
  const got = unpackAudio(packAudio(1, -480, Float32Array.from([2, -2])));
  assert.equal(got.index, -480);
  assert.deepEqual([...got.samples], [1, -1]);
});
