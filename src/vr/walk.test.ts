import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canStand, floorHeight, step } from './walk';

test('the DJ spot, jam bay and start point are reachable', () => {
  assert.ok(canStand(0, 1.5));
  assert.ok(canStand(0, -2.85));
  assert.ok(canStand(4.2, -1.75));
});

test('walls and the desk stop you, and you slide along them', () => {
  assert.deepEqual(step(0, -2.88, 0, -0.1), { x: 0, z: -2.88 });
  assert.deepEqual(step(5.79, 0, 0.1, 0.1), { x: 5.79, z: 0.1 });
});

test('you can always walk back out of furniture', () => {
  assert.deepEqual(step(0, -3.5, 0, 0.1), { x: 0, z: -3.4 });
});

test('the DJ platform is a step up', () => {
  assert.equal(floorHeight(0, -2.85), 0.18);
  assert.equal(floorHeight(0, 0), 0);
});
