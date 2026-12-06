// Orbital space renderer: parallax starfield, multi-biome planets with rings/terminators, SV Meridiana silhouette, visible drift/thrust vectors, and harmonic scan waves.
import { createSeededRandom, VIEWPORT_HEIGHT, VIEWPORT_WIDTH } from './seeded-rng.js';
import { predictDriftTrajectory } from './ship-physics.js';

let cachedStarSeed = null;
let cachedStars = [];

function ensureBackgroundStars(seed) {
  if (cachedStarSeed === seed && cachedStars.length > 0) return cachedStars;
  cachedStarSeed = seed;
  const rng = createSeededRandom(seed ^ 0x2468ace1);
  cachedStars = [];
  const tints = ['#f2ead8', '#dce8f2', '#f5cb78', '#9ee8df'];
  for (let i = 0; i < 210; i += 1) {
    cachedStars.push({
      x: (rng() - 0.5) * 3600,
      y: (rng() - 0.5) * 3600,
      depth: 0.18 + rng() * 0.65,
      r: 0.7 + rng() * 1.7,
      tint: tints[i % tints.length],
      alpha: 0.35 + rng() * 0.6,
    });
  }
  return cachedStars;
}

export function renderOrbitalSpaceScene(ctx, gameState) {
  const { ship, currentSystem: sys } = gameState;
  const playWidth = 958;
  const camCenterX = playWidth * 0.5;
  const camCenterY = 62 + 680 * 0.5;
  const camX = ship.x;
  const camY = ship.y;

  // Deep abyssal observatory background
  const bgGrad = ctx.createRadialGradient(camCenterX, camCenterY, 60, camCenterX, camCenterY, 860);
  bgGrad.addColorStop(0, '#0d1926');
  bgGrad.addColorStop(0.6, '#08111b');
  bgGrad.addColorStop(1, '#050a10');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 62, playWidth, 680);
  ctx.clip();

  // Parallax starfield
  const stars = ensureBackgroundStars(gameState.seed);
  for (const s of stars) {
    const sx = ((s.x - camX * s.depth) % 1800 + 1800) % 1800 - 260;
    const sy = ((s.y - camY * s.depth) % 1200 + 1200) % 1200 - 200;
    if (sx < 0 || sx > playWidth || sy < 62 || sy > 742) continue;
    ctx.globalAlpha = s.alpha;
    ctx.fillStyle = s.tint;
    ctx.beginPath();
    ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.translate(camCenterX - camX, camCenterY - camY);

  // Ionized nebula shoal pockets (propellant scoop zones)
  for (const shoal of sys.shoals) {
    const grad = ctx.createRadialGradient(shoal.x, shoal.y, 18, shoal.x, shoal.y, shoal.radius);
    if (shoal.hue === 'teal') {
      grad.addColorStop(0, 'rgba(62, 208, 196, 0.20)');
      grad.addColorStop(0.6, 'rgba(34, 128, 145, 0.09)');
      grad.addColorStop(1, 'rgba(7, 13, 20, 0)');
    } else {
      grad.addColorStop(0, 'rgba(212, 162, 67, 0.18)');
      grad.addColorStop(0.6, 'rgba(168, 96, 48, 0.08)');
      grad.addColorStop(1, 'rgba(7, 13, 20, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(shoal.x, shoal.y, shoal.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = shoal.hue === 'teal' ? 'rgba(62, 208, 196, 0.24)' : 'rgba(212, 162, 67, 0.24)';
    ctx.setLineDash([6, 8]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(shoal.x, shoal.y, shoal.radius * 0.82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(184, 196, 208, 0.72)';
    ctx.font = '11px "Consolas", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ION SHOAL · SCOOP ZONE', shoal.x, shoal.y - shoal.radius * 0.82 - 6);
  }

  // Astrolabe orbital rings with degree ticks
  for (const planet of sys.planets) {
    ctx.strokeStyle = 'rgba(212, 162, 67, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, planet.orbitRadius, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Central star & fuel scoop envelope
  drawCentralStar(ctx, sys, gameState.elapsedTime);

  // Active harmonic scan wave rings & echo return arcs
  drawHarmonicScanWaves(ctx, gameState);

  // Planets and moons
  for (const planet of sys.planets) {
    drawPlanetBody(ctx, planet, ship, gameState.elapsedTime);
  }

  // Survey vessel wake, drift trajectory vector, slingshot arc, and hull silhouette
  drawSurveyVesselAndVectors(ctx, gameState);

  ctx.restore();
}

function drawCentralStar(ctx, sys, time) {
  const r = sys.starRadius;
  const corona = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.9);
  corona.addColorStop(0, '#fff7de');
  corona.addColorStop(0.28, sys.starColor);
  corona.addColorStop(0.62, 'rgba(239, 100, 69, 0.22)');
  corona.addColorStop(1, 'rgba(7, 13, 20, 0)');
  ctx.fillStyle = corona;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.9, 0, Math.PI * 2);
  ctx.fill();

  // Solar core
  ctx.fillStyle = sys.starColor;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fff9e6';
  ctx.beginPath();
  ctx.arc(-r * 0.18, -r * 0.18, r * 0.58, 0, Math.PI * 2);
  ctx.fill();

  // Corona scoop ring or anchorage depot ring
  ctx.strokeStyle = sys.hasDepot ? 'rgba(62, 208, 196, 0.42)' : 'rgba(212, 162, 67, 0.30)';
  ctx.setLineDash([5, 6]);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, sys.hasDepot ? 225 : r + 125, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(sys.name.toUpperCase(), 0, r + 24);
  ctx.fillStyle = sys.hasDepot ? '#3ed0c4' : '#d4a243';
  ctx.font = '11px "Consolas", monospace';
  const subLabel = sys.hasDepot ? `${sys.starType} · ANCHORAGE REFUEL RING` : `${sys.starType} · CORONA SKIM RING`;
  ctx.fillText(subLabel, 0, r + 40);

  // Rotating brass beacon ticks if depot present
  if (sys.hasDepot) {
    for (let i = 0; i < 4; i += 1) {
      const a = time * 0.35 + (i * Math.PI) / 2;
      const bx = Math.cos(a) * 225;
      const by = Math.sin(a) * 225;
      ctx.fillStyle = '#3ed0c4';
      ctx.fillRect(bx - 3, by - 3, 6, 6);
    }
  }
}

export function drawPlanetBody(ctx, planet, ship, time) {
  const { x, y, radius: r, archetype } = planet;
  const sunAngle = Math.atan2(y, x); // Direction away from central star at (0,0)

  ctx.save();
  ctx.translate(x, y);

  // Back half of planetary rings
  if (planet.hasRings) {
    ctx.save();
    ctx.rotate(planet.ringTilt);
    ctx.strokeStyle = archetype.kind === 'brass_monolith' ? 'rgba(245, 203, 108, 0.65)' : 'rgba(233, 216, 180, 0.48)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.95, r * 0.56, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = 'rgba(62, 208, 196, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.58, r * 0.44, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Atmosphere outer rim
  const glow = ctx.createRadialGradient(0, 0, r * 0.85, 0, 0, r * 1.38);
  glow.addColorStop(0, 'rgba(255,255,255,0)');
  glow.addColorStop(0.65, planet.scanned ? 'rgba(62, 208, 196, 0.22)' : 'rgba(212, 162, 67, 0.14)');
  glow.addColorStop(1, 'rgba(7, 13, 20, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
  ctx.fill();

  // Clipped planet disc with biome surface detail
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = archetype.baseColor;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  if (archetype.kind === 'ringed_jovian') {
    ctx.rotate(planet.ringTilt * 0.5);
    for (let b = -3; b <= 3; b += 1) {
      ctx.fillStyle = b % 2 === 0 ? archetype.bandColor : archetype.accentColor;
      ctx.globalAlpha = 0.42;
      ctx.fillRect(-r, b * (r * 0.26) - 4, r * 2, r * 0.16);
    }
    ctx.globalAlpha = 1;
  } else if (archetype.kind === 'cryo_brine') {
    ctx.strokeStyle = archetype.accentColor;
    ctx.lineWidth = 2;
    for (let k = -2; k <= 2; k += 1) {
      ctx.beginPath();
      ctx.moveTo(-r, k * 10);
      ctx.quadraticCurveTo(0, k * 10 + (k % 2 === 0 ? 12 : -12), r, k * 8);
      ctx.stroke();
    }
  } else if (archetype.kind === 'tidal_magma') {
    ctx.strokeStyle = archetype.accentColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, -r * 0.5);
    ctx.lineTo(0, 4);
    ctx.lineTo(r * 0.75, -r * 0.2);
    ctx.moveTo(-4, 2);
    ctx.lineTo(r * 0.35, r * 0.72);
    ctx.stroke();
  } else if (archetype.kind === 'karst_biosphere') {
    ctx.fillStyle = archetype.accentColor;
    ctx.globalAlpha = 0.48;
    ctx.beginPath();
    ctx.arc(-r * 0.28, -r * 0.15, r * 0.42, 0, Math.PI * 2);
    ctx.arc(r * 0.32, r * 0.25, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (archetype.kind === 'brass_monolith') {
    ctx.strokeStyle = archetype.accentColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.moveTo(0, -r);
    ctx.lineTo(0, r);
    ctx.stroke();
  }

  // Realistic directional nightside shadow away from star
  ctx.rotate(sunAngle);
  const shade = ctx.createLinearGradient(-r, 0, r, 0);
  shade.addColorStop(0, 'rgba(255, 248, 225, 0.14)');
  shade.addColorStop(0.45, 'rgba(7, 13, 20, 0.05)');
  shade.addColorStop(0.75, 'rgba(5, 10, 16, 0.68)');
  shade.addColorStop(1, 'rgba(5, 10, 16, 0.88)');
  ctx.fillStyle = shade;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();

  // Front half of planetary rings
  if (planet.hasRings) {
    ctx.save();
    ctx.rotate(planet.ringTilt);
    ctx.strokeStyle = archetype.kind === 'brass_monolith' ? 'rgba(245, 203, 108, 0.85)' : 'rgba(233, 216, 180, 0.72)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.95, r * 0.56, 0, 0, Math.PI);
    ctx.stroke();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = 'rgba(62, 208, 196, 0.52)';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.58, r * 0.44, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  // Orbiting moons
  for (let m = 0; m < planet.moonCount; m += 1) {
    const ma = time * (0.9 + m * 0.5) + m * 2.4;
    const mr = r + 20 + m * 14;
    ctx.fillStyle = '#d7e0e8';
    ctx.beginPath();
    ctx.arc(Math.cos(ma) * mr, Math.sin(ma) * mr * 0.72, 3.8 - m * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Graduated astrolabe brackets once scanned
  if (planet.scanned) {
    ctx.strokeStyle = planet.excavated ? '#9be8b0' : planet.holdsStele || planet.holdsApexCore ? '#f5cb6c' : '#3ed0c4';
    ctx.lineWidth = 1.6;
    const br = r + 11;
    for (let q = 0; q < 4; q += 1) {
      const a0 = q * (Math.PI / 2) + 0.22;
      ctx.beginPath();
      ctx.arc(0, 0, br, a0, a0 + 0.55);
      ctx.stroke();
    }
  }

  // Crisp readable planet label & resource yield tag
  const distToShip = Math.hypot(ship.x - x, ship.y - y);
  const canLand = distToShip <= r + 95;
  const labelY = -r - (planet.scanned ? 34 : 20);

  ctx.textAlign = 'center';
  if (!planet.scanned) {
    ctx.fillStyle = 'rgba(12, 21, 32, 0.84)';
    ctx.strokeStyle = 'rgba(212, 162, 67, 0.65)';
    ctx.lineWidth = 1;
    ctx.fillRect(-84, labelY - 13, 168, 22);
    ctx.strokeRect(-84, labelY - 13, 168, 22);
    ctx.fillStyle = '#f2ead8';
    ctx.font = 'bold 11px "Consolas", monospace';
    ctx.fillText('UNCHARTED · SCAN [E]', 0, labelY + 2);
  } else {
    const boxW = 206;
    const boxH = canLand ? 52 : 38;
    ctx.fillStyle = 'rgba(10, 18, 28, 0.88)';
    ctx.strokeStyle = planet.holdsStele || planet.holdsApexCore ? '#f5cb6c' : '#3ed0c4';
    ctx.lineWidth = 1.3;
    ctx.fillRect(-boxW / 2, labelY - 15, boxW, boxH);
    ctx.strokeRect(-boxW / 2, labelY - 15, boxW, boxH);

    ctx.fillStyle = '#f2ead8';
    ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
    const statusMark = planet.excavated ? ' [SURVEYED]' : '';
    ctx.fillText(`${planet.name.toUpperCase()}${statusMark}`, 0, labelY - 1);

    ctx.fillStyle = planet.holdsStele || planet.holdsApexCore ? '#f5cb6c' : '#8ef0e6';
    ctx.font = '11px "Consolas", monospace';
    const detail = planet.excavated
      ? `${planet.siteName} logged`
      : `+${planet.fuelYield}u Fuel · +${planet.coreYield} Core · ${planet.dataYield}b`;
    ctx.fillText(detail, 0, labelY + 15);

    if (canLand) {
      ctx.fillStyle = '#ef6445';
      ctx.font = 'bold 11px "Consolas", monospace';
      ctx.fillText('PRESS [F] DEPLOY ROVER', 0, labelY + 31);
    }
  }

  ctx.restore();
}

export function drawHarmonicScanWaves(ctx, gameState) {
  for (const pulse of gameState.scanPulses) {
    ctx.save();
    ctx.strokeStyle = `rgba(62, 208, 196, ${(pulse.alpha * 0.85).toFixed(3)})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(pulse.x, pulse.y, pulse.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(212, 162, 67, ${(pulse.alpha * 0.55).toFixed(3)})`;
    ctx.setLineDash([8, 10]);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(pulse.x, pulse.y, Math.max(8, pulse.radius - 22), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Range bearing readout on wave front
    ctx.fillStyle = `rgba(242, 234, 216, ${(pulse.alpha * 0.95).toFixed(3)})`;
    ctx.font = 'bold 11px "Consolas", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`PING ${Math.round(pulse.radius)} km`, pulse.x + pulse.radius * 0.71 + 6, pulse.y - pulse.radius * 0.71);
    ctx.restore();
  }

  // Answered scan echo arcs curving back to the vessel
  const { ship } = gameState;
  for (const echo of gameState.scanEchoes) {
    const t = echo.timer / echo.maxTimer;
    ctx.save();
    ctx.strokeStyle = echo.isRelic
      ? `rgba(245, 203, 108, ${(t * 0.82).toFixed(3)})`
      : `rgba(62, 208, 196, ${(t * 0.72).toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(echo.fromX, echo.fromY);
    const midX = (echo.fromX + ship.x) * 0.5 + 24;
    const midY = (echo.fromY + ship.y) * 0.5 - 28;
    ctx.quadraticCurveTo(midX, midY, ship.x, ship.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}

export function drawSurveyVesselAndVectors(ctx, gameState) {
  const { ship, currentSystem: sys } = gameState;

  // 1. Historical propellant wake trail
  if (ship.wakeTrail.length > 1) {
    for (let i = 1; i < ship.wakeTrail.length; i += 1) {
      const p0 = ship.wakeTrail[i - 1];
      const p1 = ship.wakeTrail[i];
      const frac = i / ship.wakeTrail.length;
      const alpha = frac * 0.78;
      ctx.strokeStyle = p1.boost ? `rgba(245, 203, 108, ${alpha})` : `rgba(62, 208, 196, ${alpha})`;
      ctx.lineWidth = 1.6 + frac * 2.4;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  }

  // 2. Exhaust plume particles
  for (const pt of ship.particles) {
    const a = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.kind === 'slingshot'
      ? `rgba(245, 203, 108, ${a})`
      : `rgba(239, 100, 69, ${a})`;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * a + 1, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Predicted Newtonian drift curve (shows gravity bend and drift clearly!)
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > 8) {
    const driftPts = predictDriftTrajectory(ship, sys, 22, 0.14);
    ctx.save();
    ctx.strokeStyle = 'rgba(62, 208, 196, 0.65)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    for (const dp of driftPts) ctx.lineTo(dp.x, dp.y);
    ctx.stroke();
    ctx.setLineDash([]);

    const tip = driftPts[8] || driftPts[driftPts.length - 1];
    if (tip) {
      ctx.fillStyle = '#3ed0c4';
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b8ece6';
      ctx.font = 'bold 11px "Consolas", monospace';
      ctx.textAlign = 'left';
      const assistTag = ship.slingshotBoost > 0 ? ` · SLINGSHOT +${Math.round(ship.slingshotBoost * 100)}%` : '';
      ctx.fillText(`DRIFT ${Math.round(speed)} m/s${assistTag}`, tip.x + 8, tip.y - 6);
    }
    ctx.restore();
  }

  // 4. Bearing needle toward nearest unscanned world
  const unscanned = sys.planets.find((p) => !p.scanned) || sys.planets[0];
  if (unscanned) {
    const bAng = Math.atan2(unscanned.y - ship.y, unscanned.x - ship.x);
    const bx = ship.x + Math.cos(bAng) * 44;
    const by = ship.y + Math.sin(bAng) * 44;
    ctx.fillStyle = '#d4a243';
    ctx.beginPath();
    ctx.moveTo(bx + Math.cos(bAng) * 7, by + Math.sin(bAng) * 7);
    ctx.lineTo(bx + Math.cos(bAng + 2.4) * 5, by + Math.sin(bAng + 2.4) * 5);
    ctx.lineTo(bx + Math.cos(bAng - 2.4) * 5, by + Math.sin(bAng - 2.4) * 5);
    ctx.closePath();
    ctx.fill();
  }

  // 5. SV Meridiana unmistakable catamaran-keel silhouette
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);

  // Main gimbaled plasma cone when burning
  if (ship.throttle > 0) {
    const flameLen = 20 + ship.throttle * 24;
    ctx.fillStyle = '#ef6445';
    ctx.beginPath();
    ctx.moveTo(-19, -7);
    ctx.lineTo(-19 - flameLen, 0);
    ctx.lineTo(-19, 7);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fff2c6';
    ctx.beginPath();
    ctx.moveTo(-18, -3.5);
    ctx.lineTo(-18 - flameLen * 0.58, 0);
    ctx.lineTo(-18, 3.5);
    ctx.closePath();
    ctx.fill();
  }

  // RCS cold-gas attitude puffs when turning or retro-braking
  if (ship.turning !== 0 || ship.braking) {
    ctx.strokeStyle = 'rgba(242, 234, 216, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (ship.braking) {
      ctx.moveTo(22, -8);
      ctx.lineTo(33, -12);
      ctx.moveTo(22, 8);
      ctx.lineTo(33, 12);
    }
    if (ship.turning > 0) {
      ctx.moveTo(16, -11);
      ctx.lineTo(20, -21);
      ctx.moveTo(-14, 12);
      ctx.lineTo(-18, 22);
    } else if (ship.turning < 0) {
      ctx.moveTo(16, 11);
      ctx.lineTo(20, 21);
      ctx.moveTo(-14, -12);
      ctx.lineTo(-18, -22);
    }
    ctx.stroke();
  }

  // Port and starboard catamaran magnetometer prongs
  ctx.fillStyle = '#245869';
  ctx.strokeStyle = '#f2ead8';
  ctx.lineWidth = 1.4;

  // Upper/port keel hull
  ctx.beginPath();
  ctx.moveTo(26, -6);
  ctx.lineTo(6, -14);
  ctx.lineTo(-18, -12);
  ctx.lineTo(-21, -5);
  ctx.lineTo(14, -3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Lower/starboard keel hull
  ctx.beginPath();
  ctx.moveTo(26, 6);
  ctx.lineTo(6, 14);
  ctx.lineTo(-18, 12);
  ctx.lineTo(-21, 5);
  ctx.lineTo(14, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Central spine & Scarab-4 rover bay pod
  ctx.fillStyle = '#f2ead8';
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(4, -7);
  ctx.lineTo(-16, -6);
  ctx.lineTo(-19, 0);
  ctx.lineTo(-16, 6);
  ctx.lineTo(4, 7);
  ctx.closePath();
  ctx.fill();

  // Brass astrolabe bridge canopy
  ctx.fillStyle = '#3ed0c4';
  ctx.strokeStyle = '#d4a243';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(2, 0, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rotating parabolic sensor dish on port outrigger
  ctx.save();
  ctx.translate(-4, -14);
  ctx.rotate(ship.dishAngle - ship.angle);
  ctx.strokeStyle = '#d4a243';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 6, -1.1, 1.1);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(6, 0);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}
