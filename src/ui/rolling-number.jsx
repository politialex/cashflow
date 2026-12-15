import { createElement as h, useEffect, useRef } from 'react';
import { motion, animate } from 'motion/react';
import { prefersReducedMotion, transition } from '../motion-tokens.js';

const STAGGER = 0.02;

function align(previous, next) {
  const width = Math.max(previous.length, next.length);
  return [previous.padStart(width, '\u2007'), next.padStart(width, '\u2007')];
}

function Digit({ next, previous, delay, roll }) {
  if (!roll || next === previous) {
    return h('span', { className: 'rolling-window' }, next);
  }
  return h('span', { className: 'rolling-window', 'aria-hidden': true },
    h(motion.span, {
      className: 'rolling-strip',
      initial: { y: 0 },
      animate: { y: '-1.15em' },
      transition: { ...transition.roll, delay },
    },
    h('span', null, previous),
    h('span', null, next)));
}

// Display-only odometer. First paint, scenario changes, and reduced motion are instant.
export function RollingNumber({ value, resetKey, accent = false }) {
  const text = String(value ?? '');
  const reduced = prefersReducedMotion();
  const ink = useRef(null);
  const skip = useRef(true);
  const previous = useRef(text);
  const key = useRef(resetKey);
  let roll = false;
  if (key.current !== resetKey) {
    key.current = resetKey;
    previous.current = text;
    roll = false;
  } else if (!skip.current && previous.current !== text && !reduced) {
    roll = true;
  }
  const [from, to] = align(previous.current, text);
  const digitIndexes = [];
  for (let index = 0; index < to.length; index += 1) {
    if (/\d/.test(to[index])) digitIndexes.push(index);
  }
  const span = Math.max(1, digitIndexes.length - 1);
  useEffect(() => {
    skip.current = false;
    previous.current = text;
  }, [text, resetKey]);
  useEffect(() => {
    if (!accent || !roll || !ink.current) return undefined;
    const flash = animate(ink.current, { backgroundColor: ['var(--flow-balance-flash)', 'transparent'] }, transition.roll);
    return () => flash.stop();
  }, [accent, roll, text]);
  return h('span', { className: 'rolling-number', ref: ink }, to.split('').map((glyph, index) => {
    if (!/\d/.test(glyph)) return h('span', { key: 's' + index, className: 'rolling-fixed' }, glyph);
    const order = digitIndexes.indexOf(index);
    const delay = roll ? ((digitIndexes.length - 1 - order) / span) * STAGGER : 0;
    return h(Digit, { key: 'd' + index, next: glyph, previous: from[index] || glyph, delay, roll });
  }));
}
