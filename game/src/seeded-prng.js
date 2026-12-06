// Deterministic Mulberry32 PRNG and kinematics math helpers for reproducible simulation and screenshot staging.

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 800;
export const SIM_STEP_SEC = 1 / 60;

export function createDeterministicRandom(seedInput) {
  let state = (Number(seedInput) | 0) ^ 0x9e3779b9;
  return function nextFloat() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randBetween(rng, min, max) {
  return min + rng() * (max - min);
}

export function randIntBetween(rng, min, maxInclusive) {
  return Math.floor(min + rng() * (maxInclusive - min + 1));
}

export function clampValue(val, min, max) {
  return val < min ? min : val > max ? max : val;
}

export function lerpValue(a, b, t) {
  return a + (b - a) * t;
}

export function wrapAngleRadians(rad) {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function euclideanDistance(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}
