import assert from 'node:assert/strict';
import test from 'node:test';
import { duration, easeOut, transition } from '../src/motion-tokens.js';

test('motion timings stay in the 120, 180 and 240 ms family', () => {
  assert.deepEqual(duration, { fast: 0.12, base: 0.18, slow: 0.24 });
  assert.deepEqual(easeOut, [0.2, 0.75, 0.3, 1]);
  assert.equal(transition.fast.duration, 0.12);
  assert.equal(transition.base.duration, 0.18);
  assert.equal(transition.slow.duration, 0.24);
});
