// Orbital space renderer: nebula ribbons, asteroid belt, procedural planet sprites, waypoint route planner, harmonic scan echoes, and SV Meridiana vectors.
import { CANVAS_HEIGHT, CANVAS_WIDTH, createDeterministicRandom, euclideanDistance } from './seeded-prng.js';
import { predictCurvedDriftTrajectory } from './newtonian-flight-physics.js';
import { getSystemNebulaBackdrop, renderProceduralPlanetSprite } from './planet-texture-generator.js';

let parallaxSeed = null;
let parallaxStars = [];

function ensureParallaxStars(seed) {
  if (parallaxSeed === seed && parallaxStars.length > 0) return parallaxStars;
  parallaxSeed = seed;
  const rng = createDeterministicRandom(seed ^ 0x13579bdf);
  const colors = ['#f2ead8', '#dce8f2', '#fad275', '#9ee8df'];
  parallaxStars = [];
  for (let i = 0; i < 150; i += 1) {
    parallaxStars.push({
      x: (rng() - 0.5) * 3200,
      y: (rng() - 0.5) * 3200,
      depth: 0.22 + rng() * 0.62,
      r: 0.8 + rng() * 1.8,
      color: colors[i % colors.length],
      alpha: 0.4 + rng() * 0.55,
    });
  }
  return parallaxStars;
}

export function renderOrbitalSpaceViewport(ctx, gameState) {
  const { ship, currentSystem: sys } = gameState;
  const playWidth = 958;
  const playTop = 62;
  const playHeight = 680;
  const camCenterX = playWidth * 0.5;
  const camCenterY = playTop + playHeight * 0.5;

  ctx.fillStyle = '#060b12';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, playTop, playWidth, playHeight);
  ctx.clip();

  // Cached volumetric nebula & star cluster backdrop
  const backdrop = getSystemNebulaBackdrop(sys.id, gameState.seed);
  ctx.drawImage(backdrop, 0, playTop);

  // Foreground parallax starfield
  const stars = ensureParallaxStars(gameState.seed);
  for (const s of stars) {
    const sx = ((s.x - ship.x * s.depth) % 1600 + 1600) % 1600 - 220;
    const sy = ((s.y - ship.y * s.depth) % 1100 + 1100) % 1100 - 150;
    if (sx < 0 || sx > playWidth || sy < playTop || sy > playTop + playHeight) continue;
    ctx.globalAlpha = s.alpha;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.translate(camCenterX - ship.x, camCenterY - ship.y);

  // Ionized nebula shoal pockets & Asteroid belt landmarks
  drawNebulaAndBeltBackdrop(ctx, sys, gameState.elapsedTime);

  // Central star with prominence loops & magnetosphere scoop boundary
  drawCentralCoronaStar(ctx, sys, gameState.elapsedTime);

  // Plotted in-system route leg showing fuel & Sol trade-off before committing burn
  drawInSystemWaypointRoute(ctx, gameState);

  // Active harmonic scan waves & spectral echo return arcs
  drawHarmonicScanAndEchoes(ctx, gameState);

  // Textured multi-biome worlds, rings, moons, and telemetry callouts
  for (const planet of sys.planets) {
    drawCelestialWorldAndRings(ctx, planet, ship, gameState.elapsedTime);
  }

  // SV Meridiana catamaran silhouette, ribbon wake, thrust plume, and Newtonian drift/slip vectors
  drawMeridianaAndDriftVectors(ctx, gameState);

  ctx.restore();
}

export function drawNebulaAndBeltBackdrop(ctx, sys, time) {
  for (const shoal of sys.shoals) {
    const grad = ctx.createRadialGradient(shoal.x, shoal.y, 16, shoal.x, shoal.y, shoal.radius);
    if (shoal.hue === 'teal') {
      grad.addColorStop(0, 'rgba(62, 208, 196, 0.24)');
      grad.addColorStop(0.58, 'rgba(34, 128, 145, 0.10)');
      grad.addColorStop(1, 'rgba(7, 13, 20, 0)');
    } else {
      grad.addColorStop(0, 'rgba(212, 162, 67, 0.21)');
      grad.addColorStop(0.58, 'rgba(168, 96, 48, 0.09)');
      grad.addColorStop(1, 'rgba(7, 13, 20, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(shoal.x, shoal.y, shoal.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = shoal.hue === 'teal' ? 'rgba(62, 208, 196, 0.30)' : 'rgba(212, 162, 67, 0.28)';
    ctx.setLineDash([6, 8]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(shoal.x, shoal.y, shoal.radius * 0.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(220, 232, 240, 0.78)';
    ctx.font = 'bold 10px "Consolas", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('IONIZED SHOAL · RAMJET SCOOP +FUEL', shoal.x, shoal.y - shoal.radius * 0.8 - 6);
  }

  // Graduated astrolabe orbit tracks with compass ticks
  for (const planet of sys.planets) {
    ctx.strokeStyle = 'rgba(212, 162, 67, 0.19)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, planet.orbitRadius, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Asteroid & ice-shard belt
  for (const rock of sys.beltRocks) {
    const a = rock.angle + time * 0.014;
    const rx = Math.cos(a) * rock.dist;
    const ry = Math.sin(a) * rock.dist;
    ctx.fillStyle = rock.ice ? 'rgba(158, 240, 230, 0.62)' : 'rgba(184, 166, 138, 0.52)';
    ctx.beginPath();
    ctx.arc(rx, ry, rock.size, 0, Math.PI * 2);
    ctx.fill();
  }

  // Brass Relay Derelict wreck landmark
  if (sys.derelict && !sys.derelict.salvaged) {
    const d = sys.derelict;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(0.45);
    ctx.strokeStyle = '#fad275';
    ctx.fillStyle = '#24384a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(14, 0);
    ctx.lineTo(-12, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(250, 210, 117, 0.5)';
    ctx.beginPath();
    ctx.arc(0, 0, 18 + Math.sin(time * 3) * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#fad275';
    ctx.font = '10px "Consolas", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`DERELICT RELAY (+${d.fuelBonus}u FUEL)`, d.x, d.y - 22);
  }
}

function drawCentralCoronaStar(ctx, sys, time) {
  const r = sys.starRadius;
  const corona = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 3.1);
  corona.addColorStop(0, '#fff9e6');
  corona.addColorStop(0.26, sys.starColor);
  corona.addColorStop(0.60, 'rgba(239, 100, 69, 0.25)');
  corona.addColorStop(1, 'rgba(7, 13, 20, 0)');
  ctx.fillStyle = corona;
  ctx.beginPath();
  ctx.arc(0, 0, r * 3.1, 0, Math.PI * 2);
  ctx.fill();

  // Solar prominence magnetic loops
  ctx.strokeStyle = 'rgba(255, 168, 92, 0.52)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 3; i += 1) {
    const baseA = time * 0.18 + i * 2.09;
    ctx.beginPath();
    ctx.arc(Math.cos(baseA) * (r * 0.88), Math.sin(baseA) * (r * 0.88), r * 0.34, baseA - 1.1, baseA + 1.1);
    ctx.stroke();
  }

  ctx.fillStyle = sys.starColor;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fffdf2';
  ctx.beginPath();
  ctx.arc(-r * 0.16, -r * 0.16, r * 0.62, 0, Math.PI * 2);
  ctx.fill();

  // Corona skim / depot ring
  const ringR = sys.hasDepot ? 225 : r + 130;
  ctx.strokeStyle = sys.hasDepot ? 'rgba(62, 208, 196, 0.48)' : 'rgba(212, 162, 67, 0.36)';
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(sys.name.toUpperCase(), 0, r + 24);
  ctx.fillStyle = sys.hasDepot ? '#3ed0c4' : '#fad275';
  ctx.font = '11px "Consolas", monospace';
  ctx.fillText(sys.hasDepot ? `${sys.starType} · ANCHORAGE REFUEL RING` : `${sys.starType} · CORONA SKIM RING`, 0, r + 40);
}

function drawInSystemWaypointRoute(ctx, gameState) {
  const { ship, currentSystem: sys } = gameState;
  const wp = sys.planets.find((p) => p.id === ship.waypointPlanetId)
    || sys.planets.find((p) => (p.holdsStele || p.holdsApexCore) && !p.excavated);
  if (!wp) return;

  const d = euclideanDistance(ship.x, ship.y, wp.x, wp.y);
  if (d < 85 || d > 980) return;

  const estFuel = Math.max(2, Math.round((d / 180) * gameState.vesselStats.fuelBurnRate));
  const estSols = +((d / 220) * 0.18).toFixed(1);

  ctx.save();
  ctx.strokeStyle = 'rgba(250, 210, 117, 0.58)';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(wp.x, wp.y);
  ctx.stroke();
  ctx.setLineDash([]);

  const mx = ship.x + (wp.x - ship.x) * 0.34;
  const my = ship.y + (wp.y - ship.y) * 0.34 - 24;
  const routeTag = `ROUTE: -${estFuel}u FUEL · +${estSols} SOL`;
  ctx.font = 'bold 10px "Consolas", monospace';
  const tw = ctx.measureText(routeTag).width + 14;
  ctx.fillStyle = 'rgba(10, 18, 28, 0.90)';
  ctx.strokeStyle = 'rgba(250, 210, 117, 0.75)';
  ctx.lineWidth = 1;
  ctx.fillRect(mx - tw / 2, my - 11, tw, 17);
  ctx.strokeRect(mx - tw / 2, my - 11, tw, 17);
  ctx.fillStyle = '#fad275';
  ctx.textAlign = 'center';
  ctx.fillText(routeTag, mx, my + 1);
  ctx.restore();
}

export function drawCelestialWorldAndRings(ctx, planet, ship, time) {
  const { x, y, radius: r, archetype } = planet;
  const sunAngle = Math.atan2(y, x);
  const sprite = renderProceduralPlanetSprite(planet, sunAngle);

  ctx.save();
  ctx.translate(x, y);

  // Back half of multi-band rings
  if (planet.hasRings) {
    ctx.save();
    ctx.rotate(planet.ringTilt);
    ctx.strokeStyle = archetype.kind === 'brass_orrery' ? 'rgba(250, 210, 117, 0.68)' : 'rgba(235, 220, 190, 0.50)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 2.02, r * 0.58, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = 'rgba(62, 208, 196, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.62, r * 0.45, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Draw cached high-detail procedural sphere texture
  ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);

  // Front half of multi-band rings
  if (planet.hasRings) {
    ctx.save();
    ctx.rotate(planet.ringTilt);
    ctx.strokeStyle = archetype.kind === 'brass_orrery' ? 'rgba(250, 210, 117, 0.90)' : 'rgba(235, 220, 190, 0.78)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 2.02, r * 0.58, 0, 0, Math.PI);
    ctx.stroke();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = 'rgba(62, 208, 196, 0.58)';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.62, r * 0.45, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  // Shepherd moons in live orbit
  for (let m = 0; m < planet.moonCount; m += 1) {
    const ma = time * (0.85 + m * 0.45) + m * 2.2;
    const mr = r + 22 + m * 13;
    ctx.fillStyle = m === 0 ? '#f2ead8' : '#9ee8df';
    ctx.beginPath();
    ctx.arc(Math.cos(ma) * mr, Math.sin(ma) * mr * 0.7, 4.0 - m * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Astrolabe lock brackets once scanned
  if (planet.scanned) {
    ctx.strokeStyle = planet.excavated ? '#9be8b0' : planet.holdsStele || planet.holdsApexCore ? '#fad275' : '#3ed0c4';
    ctx.lineWidth = 1.8;
    const br = r + 12;
    for (let q = 0; q < 4; q += 1) {
      const a0 = q * (Math.PI / 2) + 0.22;
      ctx.beginPath();
      ctx.arc(0, 0, br, a0, a0 + 0.55);
      ctx.stroke();
    }
  }

  const distToShip = Math.hypot(ship.x - x, ship.y - y);
  const canLand = distToShip <= r + 102;
  const labelY = -r - (planet.scanned ? 36 : 22);

  ctx.textAlign = 'center';
  if (!planet.scanned) {
    ctx.fillStyle = 'rgba(10, 18, 28, 0.88)';
    ctx.strokeStyle = 'rgba(212, 162, 67, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-88, labelY - 13, 176, 23);
    ctx.strokeRect(-88, labelY - 13, 176, 23);
    ctx.fillStyle = '#f2ead8';
    ctx.font = 'bold 11px "Consolas", monospace';
    ctx.fillText('UNCHARTED · PING [E]', 0, labelY + 2);
  } else {
    const isRelic = Boolean(planet.holdsStele || planet.holdsApexCore);
    const boxW = isRelic ? 228 : 210;
    const boxH = canLand ? 54 : 40;
    ctx.fillStyle = 'rgba(9, 17, 27, 0.91)';
    ctx.strokeStyle = isRelic ? '#fad275' : '#3ed0c4';
    ctx.lineWidth = isRelic ? 1.7 : 1.3;
    ctx.fillRect(-boxW / 2, labelY - 15, boxW, boxH);
    ctx.strokeRect(-boxW / 2, labelY - 15, boxW, boxH);

    ctx.fillStyle = isRelic ? '#fad275' : '#f2ead8';
    ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
    const prefix = planet.holdsStele ? `STELE ${planet.holdsStele} · ` : '';
    const suffix = planet.excavated ? ' [SURVEYED]' : '';
    ctx.fillText(`${prefix}${planet.name.toUpperCase()}${suffix}`, 0, labelY - 1);

    ctx.fillStyle = isRelic ? '#fff0c2' : '#8ef0e6';
    ctx.font = '11px "Consolas", monospace';
    const detail = planet.excavated
      ? `${planet.siteName} logged`
      : `+${planet.fuelYield}u Fuel · +${planet.coreYield} Core · +${planet.dataYield}b`;
    ctx.fillText(detail, 0, labelY + 15);

    if (canLand) {
      ctx.fillStyle = '#ef6445';
      ctx.font = 'bold 11px "Consolas", monospace';
      ctx.fillText('PRESS [F] DEPLOY SCARAB-4', 0, labelY + 32);
    }
  }

  ctx.restore();
}

export function drawHarmonicScanAndEchoes(ctx, gameState) {
  for (const pulse of gameState.scanPulses) {
    const visAlpha = Math.max(0.28, pulse.alpha);
    ctx.save();
    ctx.strokeStyle = `rgba(62, 208, 196, ${(visAlpha * 0.92).toFixed(3)})`;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(pulse.x, pulse.y, pulse.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(250, 210, 117, ${(visAlpha * 0.65).toFixed(3)})`;
    ctx.setLineDash([9, 9]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(pulse.x, pulse.y, Math.max(12, pulse.radius - 24), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const tagX = pulse.x + pulse.radius * 0.66;
    const tagY = pulse.y - pulse.radius * 0.66;
    const label = `HARMONIC SCAN ${Math.round(pulse.radius)} km`;
    ctx.font = 'bold 11px "Consolas", monospace';
    const tw = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(9, 18, 28, 0.90)';
    ctx.strokeStyle = '#3ed0c4';
    ctx.lineWidth = 1.2;
    ctx.fillRect(tagX, tagY - 13, tw, 20);
    ctx.strokeRect(tagX, tagY - 13, tw, 20);
    ctx.fillStyle = '#8ef0e6';
    ctx.textAlign = 'left';
    ctx.fillText(label, tagX + 7, tagY + 1);
    ctx.restore();
  }

  // Answered spectral echo return curves with live waveform badge
  const { ship } = gameState;
  gameState.scanEchoes.forEach((echo, idx) => {
    const t = Math.max(0.25, echo.timer / echo.maxTimer);
    ctx.save();
    ctx.strokeStyle = echo.isRelic
      ? `rgba(250, 210, 117, ${(t * 0.90).toFixed(3)})`
      : `rgba(62, 208, 196, ${(t * 0.82).toFixed(3)})`;
    ctx.lineWidth = 2.1;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(echo.fromX, echo.fromY);
    const midX = (echo.fromX + ship.x) * 0.5 - 10;
    const midY = (echo.fromY + ship.y) * 0.5 + 42;
    ctx.quadraticCurveTo(midX, midY, ship.x, ship.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw spectral waveform answer pill on the strongest/newest relic or planet echo
    if (idx === 0) {
      const wx = midX - 96;
      const wy = midY + 8;
      ctx.fillStyle = 'rgba(10, 19, 30, 0.92)';
      ctx.strokeStyle = echo.isRelic ? '#fad275' : '#3ed0c4';
      ctx.lineWidth = 1.3;
      ctx.fillRect(wx, wy, 192, 24);
      ctx.strokeRect(wx, wy, 192, 24);

      // Mini spectral waveform bars
      ctx.strokeStyle = echo.isRelic ? '#fad275' : '#3ed0c4';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let b = 0; b < 7; b += 1) {
        const bx = wx + 8 + b * 4;
        const amp = (b % 2 === 0 ? 7 : 3) + (b === 3 ? 3 : 0);
        ctx.moveTo(bx, wy + 12 - amp);
        ctx.lineTo(bx, wy + 12 + amp);
      }
      ctx.stroke();

      ctx.fillStyle = '#f2ead8';
      ctx.font = 'bold 10px "Consolas", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`ECHO: ${echo.siteName.slice(0, 18)}`, wx + 40, wy + 15);
    }
    ctx.restore();
  });
}

export function drawMeridianaAndDriftVectors(ctx, gameState) {
  const { ship, currentSystem: sys } = gameState;

  // 1. Curved propellant wake ribbon
  if (ship.wakeTrail.length > 1) {
    for (let i = 1; i < ship.wakeTrail.length; i += 1) {
      const p0 = ship.wakeTrail[i - 1];
      const p1 = ship.wakeTrail[i];
      const frac = i / ship.wakeTrail.length;
      const alpha = frac * 0.84;
      ctx.strokeStyle = p1.boost ? `rgba(250, 210, 117, ${alpha})` : `rgba(62, 208, 196, ${alpha})`;
      ctx.lineWidth = 1.8 + frac * 3.0;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  }

  // 2. Exhaust plume & slingshot particles
  for (const pt of ship.particles) {
    const a = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.kind === 'slingshot'
      ? `rgba(250, 210, 117, ${a})`
      : `rgba(239, 100, 69, ${a})`;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * a + 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Predicted Newtonian drift trajectory & slip-angle indicator
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > 8) {
    const driftPts = predictCurvedDriftTrajectory(ship, sys, 22, 0.14);
    ctx.save();
    ctx.strokeStyle = 'rgba(62, 208, 196, 0.78)';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    for (const dp of driftPts) ctx.lineTo(dp.x, dp.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Slip-angle arc between ship nose heading and velocity vector
    const velAngle = Math.atan2(ship.vy, ship.vx);
    if (ship.slipDegrees >= 6) {
      ctx.strokeStyle = 'rgba(250, 210, 117, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, 38, Math.min(ship.angle, velAngle), Math.max(ship.angle, velAngle));
      ctx.stroke();
    }

    const tip = driftPts[8] || driftPts[driftPts.length - 1];
    if (tip) {
      ctx.fillStyle = '#3ed0c4';
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 4, 0, Math.PI * 2);
      ctx.fill();

      const slipTag = ship.slipDegrees >= 6 ? ` · SLIP ${ship.slipDegrees}°` : '';
      const assistTag = ship.slingshotBoost > 0 ? ` · SLINGSHOT +${Math.round(ship.slingshotBoost * 100)}%` : '';
      const vecText = `DRIFT ${Math.round(speed)} m/s${slipTag}${assistTag}`;
      ctx.font = 'bold 11px "Consolas", monospace';
      const vw = ctx.measureText(vecText).width + 12;
      ctx.fillStyle = 'rgba(9, 17, 27, 0.86)';
      ctx.fillRect(tip.x + 8, tip.y - 17, vw, 19);
      ctx.fillStyle = ship.slingshotBoost > 0 ? '#fad275' : '#8ef0e6';
      ctx.textAlign = 'left';
      ctx.fillText(vecText, tip.x + 14, tip.y - 4);
    }
    ctx.restore();
  }

  // 4. SV Meridiana iconic 1.35x catamaran-keel silhouette
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  ctx.scale(1.32, 1.32);

  if (ship.throttle > 0) {
    const flameLen = 22 + ship.throttle * 26;
    ctx.fillStyle = '#ef6445';
    ctx.beginPath();
    ctx.moveTo(-19, -7.5);
    ctx.lineTo(-19 - flameLen, 0);
    ctx.lineTo(-19, 7.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fff5cc';
    ctx.beginPath();
    ctx.moveTo(-18, -3.8);
    ctx.lineTo(-18 - flameLen * 0.62, 0);
    ctx.lineTo(-18, 3.8);
    ctx.closePath();
    ctx.fill();
  }

  // RCS attitude control jets
  if (ship.turning !== 0 || ship.braking) {
    ctx.strokeStyle = 'rgba(242, 234, 216, 0.90)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (ship.braking) {
      ctx.moveTo(22, -8);
      ctx.lineTo(34, -13);
      ctx.moveTo(22, 8);
      ctx.lineTo(34, 13);
    }
    if (ship.turning > 0) {
      ctx.moveTo(16, -11);
      ctx.lineTo(21, -22);
      ctx.moveTo(-14, 12);
      ctx.lineTo(-19, 23);
    } else if (ship.turning < 0) {
      ctx.moveTo(16, 11);
      ctx.lineTo(21, 22);
      ctx.moveTo(-14, -12);
      ctx.lineTo(-19, -23);
    }
    ctx.stroke();
  }

  // Solar-scoop brass outrigger fins
  ctx.strokeStyle = '#d4a243';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-2, -13);
  ctx.lineTo(-11, -21);
  ctx.lineTo(-18, -13);
  ctx.moveTo(-2, 13);
  ctx.lineTo(-11, 21);
  ctx.lineTo(-18, 13);
  ctx.stroke();

  // Twin catamaran magnetometer prongs
  ctx.fillStyle = '#235a6c';
  ctx.strokeStyle = '#f2ead8';
  ctx.lineWidth = 1.3;

  ctx.beginPath();
  ctx.moveTo(27, -6);
  ctx.lineTo(7, -14);
  ctx.lineTo(-18, -12);
  ctx.lineTo(-21, -5);
  ctx.lineTo(14, -3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(27, 6);
  ctx.lineTo(7, 14);
  ctx.lineTo(-18, 12);
  ctx.lineTo(-21, 5);
  ctx.lineTo(14, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Central fuselage & Scarab-4 lander cradle
  ctx.fillStyle = '#f2ead8';
  ctx.beginPath();
  ctx.moveTo(19, 0);
  ctx.lineTo(5, -7);
  ctx.lineTo(-16, -6);
  ctx.lineTo(-19, 0);
  ctx.lineTo(-16, 6);
  ctx.lineTo(5, 7);
  ctx.closePath();
  ctx.fill();

  // Brass astrolabe bridge dome
  ctx.fillStyle = '#3ed0c4';
  ctx.strokeStyle = '#d4a243';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(3, 0, 5.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rotating sensor dish
  ctx.save();
  ctx.translate(-4, -14);
  ctx.rotate(ship.dishAngle - ship.angle);
  ctx.strokeStyle = '#fad275';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 6, -1.1, 1.1);
  ctx.moveTo(0, 0);
  ctx.lineTo(6, 0);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}
