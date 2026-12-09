// Durations are only the 120 / 180 / 240 ms family.
// design-tokens.json schema v1 rejects any key outside themes and sizes, so these
// stay here until token schema v2 (Linear BIT-236).

export const duration = {
  fast: 0.12,
  base: 0.18,
  slow: 0.24,
};

// standard, enter, and exit. Exits are the short 120 ms curve.
export const easing = {
  standard: [0.2, 0, 0, 1],
  enter: [0, 0, 0.2, 1],
  exit: [0.4, 0, 1, 1],
};

export const transition = {
  press: { duration: duration.fast, ease: easing.standard },
  enter: { duration: duration.base, ease: easing.enter },
  exit: { duration: duration.fast, ease: easing.exit },
  panelEnter: { duration: duration.slow, ease: easing.enter },
  panelExit: { duration: duration.base, ease: easing.exit },
  edge: { duration: duration.slow, ease: easing.enter },
  crossfade: { duration: duration.base, ease: easing.standard },
  roll: { duration: duration.slow, ease: easing.enter },
};

// Critically damped: damping = 2 * sqrt(stiffness * mass). Overshoot is ~0.
const springStiffness = 500;
const springMass = 1;
export const dropSpring = {
  type: 'spring',
  stiffness: springStiffness,
  mass: springMass,
  damping: 2 * Math.sqrt(springStiffness * springMass),
};

export function prefersReducedMotion() {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
}

export function finePointer() {
  return globalThis.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches ?? false;
}
