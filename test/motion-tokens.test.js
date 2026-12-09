import assert from 'node:assert/strict';
import test from 'node:test';
import { dropSpring, duration, easing, transition } from '../src/motion-tokens.js';

test('motion timings stay in the 120, 180 and 240 ms family', () => {
  assert.deepEqual(duration, { fast: 0.12, base: 0.18, slow: 0.24 });
  assert.deepEqual(easing.standard, [0.2, 0, 0, 1]);
  assert.deepEqual(easing.enter, [0, 0, 0.2, 1]);
  assert.deepEqual(easing.exit, [0.4, 0, 1, 1]);
  assert.equal(transition.exit.duration, 0.12);
  assert.equal(transition.enter.duration, 0.18);
  assert.ok(transition.exit.duration < transition.enter.duration);
  assert.equal(transition.edge.duration, 0.24);
  assert.equal(transition.roll.duration, 0.24);
});

test('the drop spring is critically damped', () => {
  assert.equal(dropSpring.type, 'spring');
  assert.equal(dropSpring.damping, 2 * Math.sqrt(dropSpring.stiffness * dropSpring.mass));
});
