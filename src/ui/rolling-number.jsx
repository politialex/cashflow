import { createElement as h, useEffect, useRef } from 'react';
import { motion, animate } from 'motion/react';
import { duration, prefersReducedMotion, transition } from '../motion-tokens.js';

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
export function RollingNumber({ value, resetKey, accent = false, receipt, previousAmount }) {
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
  if (receipt) roll = !receipt.reduced && !reduced && previousAmount !== text;
  const [from, to] = align(previousAmount ?? previous.current, text);
  // Roll the whole label if individual digits would temporarily acquire
  // the wrong sign, grouping separator or unit.
  const wholeLabel = receipt && roll && from.replace(/\d/g, '#') !== to.replace(/\d/g, '#');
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
    if (receipt || !accent || !roll || !ink.current) return undefined;
    const flash = animate(ink.current, { backgroundColor: ['var(--flow-balance-flash)', 'transparent'] }, transition.roll);
    return () => flash.stop();
  }, [accent, roll, text, receipt]);
  const arrival = receipt && roll ? duration.fast + duration.slow : 0;
  const digits = wholeLabel
    ? h(Digit, { next: text, previous: previousAmount, delay: arrival, roll })
    : to.split('').map((glyph, index) => {
    if (!/\d/.test(glyph)) return h('span', { key: 's' + index, className: 'rolling-fixed' }, glyph);
    const order = digitIndexes.indexOf(index);
    const delay = roll ? ((digitIndexes.length - 1 - order) / span) * STAGGER : 0;
    return h(Digit, { key: 'd' + index, next: glyph, previous: from[index] || glyph, delay: delay + arrival, roll });
  });
  if (!receipt) return h('span', { className: 'rolling-number', ref: ink }, digits);
  const timing = { ...transition.roll, delay: arrival };
  return h(motion.span, {
    key: receipt.key, className: 'rolling-number flow-receipt',
    initial: receipt.reduced ? false : { scale: 1 },
    animate: receipt.reduced ? { scale: 1 } : { scale: [1, 1.08, 1] },
    transition: timing,
  }, h(motion.span, {
    className: 'flow-receipt-flash', 'aria-hidden': true,
    initial: receipt.reduced ? false : { opacity: 0 },
    animate: { opacity: receipt.reduced ? 1 : [0, 1, 0] },
    transition: timing,
  }), digits);
}
