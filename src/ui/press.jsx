import { createElement as h } from 'react';
import { motion } from 'motion/react';
import { transition } from '../motion-tokens.js';

export function TapButton({ children, ...props }) {
  return h(motion.button, {
    whileTap: { scale: 0.96 },
    transition: transition.fast,
    ...props,
  }, children);
}
