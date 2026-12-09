import { createElement as h } from 'react';
import { motion } from 'motion/react';
import { prefersReducedMotion, transition } from '../motion-tokens.js';

export function TapButton({ children, className = '', ...props }) {
  const plain = String(className);
  if (plain.includes('node-list-item') || plain.includes('menu-entry')) return h('button', { className, ...props }, children);
  const reduced = prefersReducedMotion();
  return h(motion.button, {
    className,
    whileTap: reduced ? { opacity: 0.84 } : { scale: 0.97 },
    transition: transition.press,
    ...props,
  }, children);
}
