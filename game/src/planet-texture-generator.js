// Cached procedural offscreen canvas sprites for textured multi-biome planets and deep-space nebula ribbons.
import { createDeterministicRandom, randBetween } from './seeded-prng.js';

const planetSpriteCache = new Map();
const nebulaSpriteCache = new Map();

export function renderProceduralPlanetSprite(planet, sunAngle) {
  // Quantize sunAngle to 64 steps so orbital illumination updates smoothly while staying cached
  const angleBucket = Math.round(((sunAngle + Math.PI) / (Math.PI * 2)) * 64) & 63;
  const key = `${planet.id}:${angleBucket}`;
  if (planetSpriteCache.has(key)) return planetSpriteCache.get(key);

  if (planetSpriteCache.size > 160) {
    planetSpriteCache.clear();
  }

  const r = Math.round(planet.radius);
  const pad = 16;
  const size = (r + pad) * 2;
  const cx = size / 2;
  const cy = size / 2;

  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const g = off.getContext('2d');
  const rng = createDeterministicRandom(planet.textureSeed);
  const arch = planet.archetype;

  // Rayleigh atmospheric outer limb halo
  const halo = g.createRadialGradient(cx, cy, r * 0.82, cx, cy, r + 13);
  halo.addColorStop(0, 'rgba(255,255,255,0)');
  halo.addColorStop(0.55, `${arch.nightGlow}44`);
  halo.addColorStop(1, 'rgba(7,13,20,0)');
  g.fillStyle = halo;
  g.beginPath();
  g.arc(cx, cy, r + 13, 0, Math.PI * 2);
  g.fill();

  // Clip sphere interior
  g.save();
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.clip();

  // Base planetary sphere gradient
  const sphereGrad = g.createRadialGradient(cx - r * 0.28, cy - r * 0.28, r * 0.1, cx, cy, r * 1.1);
  sphereGrad.addColorStop(0, arch.accentColor);
  sphereGrad.addColorStop(0.38, arch.baseColor);
  sphereGrad.addColorStop(1, arch.bandColor);
  g.fillStyle = sphereGrad;
  g.fillRect(cx - r, cy - r, r * 2, r * 2);

  if (arch.kind === 'ringed_jovian') {
    g.save();
    g.translate(cx, cy);
    g.rotate(planet.ringTilt * 0.45);
    for (let b = -7; b <= 7; b += 1) {
      const y = (b / 7.5) * r;
      const h = randBetween(rng, 2.5, 6.5);
      g.fillStyle = b % 3 === 0 ? arch.secondaryBand : b % 2 === 0 ? arch.bandColor : arch.accentColor;
      g.globalAlpha = 0.34 + (b % 2) * 0.14;
      g.beginPath();
      g.moveTo(-r, y);
      g.bezierCurveTo(-r * 0.35, y + Math.sin(b) * 4, r * 0.35, y - Math.cos(b) * 4, r, y);
      g.lineTo(r, y + h);
      g.lineTo(-r, y + h);
      g.closePath();
      g.fill();
    }
    // Great Ochre Storm Vortex
    g.globalAlpha = 0.78;
    g.fillStyle = '#e86a42';
    g.strokeStyle = '#fff0cf';
    g.lineWidth = 1.4;
    g.beginPath();
    g.ellipse(r * 0.22, r * 0.16, r * 0.24, r * 0.14, 0.12, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.restore();
  } else if (arch.kind === 'cryo_brine') {
    // Polar frost caps
    g.fillStyle = 'rgba(235, 252, 255, 0.55)';
    g.fillRect(cx - r, cy - r, r * 2, r * 0.24);
    g.fillRect(cx - r, cy + r * 0.78, r * 2, r * 0.24);

    // Fractured Europa-like turquoise tectonic lineaments
    g.strokeStyle = arch.accentColor;
    g.lineWidth = 1.6;
    for (let k = 0; k < 9; k += 1) {
      g.globalAlpha = 0.42 + (k % 3) * 0.16;
      g.beginPath();
      g.moveTo(cx + randBetween(rng, -r, -r * 0.2), cy + randBetween(rng, -r * 0.8, r * 0.8));
      g.quadraticCurveTo(
        cx + randBetween(rng, -r * 0.4, r * 0.4),
        cy + randBetween(rng, -r * 0.7, r * 0.7),
        cx + randBetween(rng, r * 0.2, r),
        cy + randBetween(rng, -r * 0.8, r * 0.8),
      );
      g.stroke();
    }
    g.globalAlpha = 1;
  } else if (arch.kind === 'tidal_magma') {
    // Dark basaltic cratons + incandescent lava river conduits
    for (let c = 0; c < 7; c += 1) {
      g.fillStyle = arch.secondaryBand;
      g.globalAlpha = 0.65;
      g.beginPath();
      g.arc(cx + randBetween(rng, -r * 0.7, r * 0.7), cy + randBetween(rng, -r * 0.7, r * 0.7), randBetween(rng, 6, 15), 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 0.92;
    g.strokeStyle = '#ff7b3d';
    g.lineWidth = 2.2;
    for (let v = 0; v < 5; v += 1) {
      g.beginPath();
      g.moveTo(cx + randBetween(rng, -r * 0.8, 0), cy + randBetween(rng, -r * 0.7, r * 0.7));
      g.lineTo(cx + randBetween(rng, -r * 0.2, r * 0.3), cy + randBetween(rng, -r * 0.5, r * 0.5));
      g.lineTo(cx + randBetween(rng, 0, r * 0.85), cy + randBetween(rng, -r * 0.7, r * 0.7));
      g.stroke();
    }
    g.globalAlpha = 1;
  } else if (arch.kind === 'karst_biosphere') {
    // Sculpted archipelago continents + swirling white cloud wisps
    g.fillStyle = arch.accentColor;
    for (let m = 0; m < 7; m += 1) {
      g.globalAlpha = 0.52;
      g.beginPath();
      g.ellipse(
        cx + randBetween(rng, -r * 0.65, r * 0.65),
        cy + randBetween(rng, -r * 0.6, r * 0.6),
        randBetween(rng, 7, 18),
        randBetween(rng, 5, 13),
        randBetween(rng, 0, 3.14),
        0,
        Math.PI * 2,
      );
      g.fill();
    }
    g.strokeStyle = 'rgba(248, 250, 245, 0.52)';
    g.lineWidth = 2.2;
    for (let w = -2; w <= 2; w += 1) {
      g.beginPath();
      g.arc(cx + w * 6, cy + w * 8, r * 0.55, 0.2, 1.8);
      g.stroke();
    }
    g.globalAlpha = 1;
  } else if (arch.kind === 'brass_orrery') {
    // Engraved brass astrolabe meridians & glowing turquoise core conduits
    g.strokeStyle = '#3ed0c4';
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
    g.arc(cx, cy, r * 0.4, 0, Math.PI * 2);
    g.stroke();

    g.strokeStyle = arch.accentColor;
    g.lineWidth = 2.0;
    for (let a = 0; a < 4; a += 1) {
      const th = (a * Math.PI) / 4;
      g.beginPath();
      g.moveTo(cx - Math.cos(th) * r, cy - Math.sin(th) * r);
      g.lineTo(cx + Math.cos(th) * r, cy + Math.sin(th) * r);
      g.stroke();
    }
  }

  // Directional terminator shadow oriented away from central star + nightside emissive features
  g.save();
  g.translate(cx, cy);
  g.rotate(sunAngle);
  const term = g.createLinearGradient(-r, 0, r, 0);
  term.addColorStop(0, 'rgba(255, 248, 226, 0.18)');
  term.addColorStop(0.42, 'rgba(7, 13, 20, 0.04)');
  term.addColorStop(0.68, 'rgba(5, 10, 16, 0.70)');
  term.addColorStop(1, 'rgba(4, 8, 14, 0.90)');
  g.fillStyle = term;
  g.fillRect(-r, -r, r * 2, r * 2);

  // Subtle glowing nightside thermal/bioluminescent/relic lights on dark hemisphere
  g.fillStyle = arch.nightGlow;
  for (let n = 0; n < 6; n += 1) {
    const nx = randBetween(rng, r * 0.22, r * 0.76);
    const ny = randBetween(rng, -r * 0.58, r * 0.58);
    if (nx * nx + ny * ny < r * r * 0.78) {
      g.globalAlpha = 0.65;
      g.beginPath();
      g.arc(nx, ny, randBetween(rng, 1.1, 2.2), 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();

  // Crisp atmospheric rim highlight on sunward limb
  g.save();
  g.translate(cx, cy);
  g.rotate(sunAngle + Math.PI);
  g.strokeStyle = 'rgba(255, 247, 224, 0.55)';
  g.lineWidth = 2.2;
  g.beginPath();
  g.arc(0, 0, r - 1, -1.05, 1.05);
  g.stroke();
  g.restore();

  g.restore();
  planetSpriteCache.set(key, off);
  return off;
}

export function getSystemNebulaBackdrop(systemId, seed) {
  const key = `${systemId}:${seed}`;
  if (nebulaSpriteCache.has(key)) return nebulaSpriteCache.get(key);
  if (nebulaSpriteCache.size > 8) nebulaSpriteCache.clear();

  const w = 960;
  const h = 680;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const g = off.getContext('2d');
  const rng = createDeterministicRandom(seed ^ systemId.length * 4099);

  // Deep petrol-obsidian base
  const base = g.createRadialGradient(w * 0.46, h * 0.48, 40, w * 0.5, h * 0.5, 640);
  base.addColorStop(0, '#0f1f30');
  base.addColorStop(0.55, '#09131f');
  base.addColorStop(1, '#050a11');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  // Sweeping Glass Shoals nebula filaments (verdigris teal & warm brass dust, never AI purple!)
  const clouds = [
    { x: w * 0.68, y: h * 0.28, r: 310, color: 'rgba(46, 158, 172, 0.13)' },
    { x: w * 0.32, y: h * 0.72, r: 290, color: 'rgba(212, 154, 64, 0.10)' },
    { x: w * 0.80, y: h * 0.66, r: 250, color: 'rgba(62, 208, 196, 0.09)' },
  ];
  for (const c of clouds) {
    const cg = g.createRadialGradient(c.x, c.y, 12, c.x, c.y, c.r);
    cg.addColorStop(0, c.color);
    cg.addColorStop(1, 'rgba(5, 10, 17, 0)');
    g.fillStyle = cg;
    g.beginPath();
    g.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    g.fill();
  }

  // Background star cluster dust
  for (let i = 0; i < 160; i += 1) {
    const sx = rng() * w;
    const sy = rng() * h;
    const sr = rng() < 0.12 ? 1.7 : 0.9;
    g.fillStyle = i % 5 === 0 ? '#fad275' : i % 3 === 0 ? '#9ef0e6' : '#f2ead8';
    g.globalAlpha = 0.25 + rng() * 0.55;
    g.beginPath();
    g.arc(sx, sy, sr, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  nebulaSpriteCache.set(key, off);
  return off;
}
