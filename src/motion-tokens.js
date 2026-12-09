// Durations are the 120 / 180 / 240 ms family from the board motion spec.
// design-tokens.json schema v1 rejects any key outside themes and sizes, so these
// stay here until token schema v2 (Linear BIT-236).

export const easeOut = [0.2, 0.75, 0.3, 1];

export const duration = {
  fast: 0.12,
  base: 0.18,
  slow: 0.24,
};

export const transition = {
  fast: { duration: duration.fast, ease: easeOut },
  base: { duration: duration.base, ease: easeOut },
  slow: { duration: duration.slow, ease: easeOut },
};

export const enterOffset = 6;

export function prefersReducedMotion() {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
}
