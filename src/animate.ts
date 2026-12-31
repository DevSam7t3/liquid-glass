import type { Spring } from './spring.js';

/** Step used for the first frame, when there is no previous timestamp yet. */
const FIRST_FRAME = 1 / 60;
/** Longest step in seconds, so returning to a background tab does not jump. */
const MAX_FRAME = 0.1;

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface Animator {
  /** Start the loop unless it is already running. */
  kick(): void;
  /** Stop for good. Later kicks are ignored. */
  stop(): void;
}

/**
 * Runs `step` once per frame until every spring has settled. `step` receives the real
 * elapsed time, so animations last equally long on 60 Hz and 120 Hz screens. With
 * reduced motion, springs jump straight to their target.
 */
export function createAnimator(springs: Spring[], step: (dt: number) => void): Animator {
  let frame: number | null = null;
  let last: number | null = null;
  let stopped = false;

  function loop(now: number) {
    const dt = last === null ? FIRST_FRAME : Math.min(MAX_FRAME, Math.max(0, (now - last) / 1000));
    last = now;
    step(dt);
    if (prefersReducedMotion()) {
      springs.forEach((s) => {
        s.value = s.target;
        s.velocity = 0;
      });
      step(0);
    }
    if (stopped || springs.every((s) => s.isSettled())) {
      frame = null;
      last = null;
    } else {
      frame = requestAnimationFrame(loop);
    }
  }

  return {
    kick() {
      if (frame === null && !stopped) frame = requestAnimationFrame(loop);
    },
    stop() {
      stopped = true;
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    },
  };
}
