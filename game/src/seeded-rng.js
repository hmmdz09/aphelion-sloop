// Deterministic Mulberry32 PRNG and math helpers so every seed and staged screenshot reproduces identically.

export const VIEWPORT_WIDTH = 1280;
export const VIEWPORT_HEIGHT = 800;
export const FIXED_DT = 1 / 60;

export function hashSeed(input) {
  let h = 2166136261 >>> 0;
  const text = String(input);
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRandom(seedValue) {
  let state = (Number(seedValue) | 0) ^ 0x9e3779b9;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomRange(rng, min, max) {
  return min + rng() * (max - min);
}

export function randomInt(rng, min, maxInclusive) {
  return Math.floor(min + rng() * (maxInclusive - min + 1));
}

export function clamp(val, min, max) {
  return val < min ? min : val > max ? max : val;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function normalizeAngle(rad) {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function distHypot(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}
