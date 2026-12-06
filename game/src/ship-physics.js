// Newtonian orbital flight, visible drift trajectory prediction, gravity-slingshot assist, and corona fuel scooping.
import { clamp, distHypot, normalizeAngle } from './seeded-rng.js';

export function createSurveyVessel() {
  return {
    x: -320,
    y: 120,
    vx: 38,
    vy: -42,
    angle: -0.52,
    angVel: 0,
    throttle: 0,
    turning: 0,
    braking: false,
    fuel: 108,
    hull: 100,
    scoopingRate: 0,
    slingshotBoost: 0,
    slingshotBodyName: '',
    nearestPlanet: null,
    nearestDist: Infinity,
    dishAngle: 0,
    wakeTrail: [],
    wakeTimer: 0,
    particles: [],
  };
}

export function computeGravityAtPoint(system, px, py) {
  let gx = 0;
  let gy = 0;
  // Central star mild gravity outside corona
  const starDist = Math.max(95, Math.hypot(px, py));
  const starPull = 540000 / (starDist * starDist);
  gx += (-px / starDist) * starPull;
  gy += (-py / starDist) * starPull;

  for (const planet of system.planets) {
    const dx = planet.x - px;
    const dy = planet.y - py;
    const d = Math.max(planet.radius + 22, Math.hypot(dx, dy));
    if (d < 460) {
      const pull = (planet.mass * 5.2) / (d * d);
      gx += (dx / d) * pull;
      gy += (dy / d) * pull;
    }
  }
  return { gx, gy };
}

export function computeSlingshotAssist(ship, system) {
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed < 35) return { boost: 0, bodyName: '' };
  for (const planet of system.planets) {
    const dx = ship.x - planet.x;
    const dy = ship.y - planet.y;
    const d = Math.hypot(dx, dy);
    const bandMin = planet.radius + 26;
    const bandMax = planet.radius + 125;
    if (d >= bandMin && d <= bandMax) {
      // Tangential alignment grants orbital slingshot assist
      const rx = dx / d;
      const ry = dy / d;
      const vxNorm = ship.vx / speed;
      const vyNorm = ship.vy / speed;
      const tangential = Math.abs(rx * vyNorm - ry * vxNorm);
      if (tangential > 0.58) {
        return { boost: +(0.22 + 0.18 * tangential).toFixed(2), bodyName: planet.name };
      }
    }
  }
  return { boost: 0, bodyName: '' };
}

export function predictDriftTrajectory(ship, system, steps = 26, stepSec = 0.14) {
  const pts = [];
  let px = ship.x;
  let py = ship.y;
  let pvx = ship.vx;
  let pvy = ship.vy;
  for (let i = 0; i < steps; i += 1) {
    const { gx, gy } = computeGravityAtPoint(system, px, py);
    pvx += gx * stepSec;
    pvy += gy * stepSec;
    px += pvx * stepSec;
    py += pvy * stepSec;
    pts.push({ x: px, y: py });
  }
  return pts;
}

export function stepOrbitalFlight(ship, system, vesselStats, controls, dt, rng) {
  // Steering & RCS attitude damping
  const turnInput = controls.turn;
  ship.turning = turnInput;
  if (turnInput !== 0) {
    ship.angVel = clamp(ship.angVel + turnInput * vesselStats.turnSpeed * 3.8 * dt, -vesselStats.turnSpeed, vesselStats.turnSpeed);
  } else {
    ship.angVel *= Math.pow(0.04, dt);
  }
  ship.angle = normalizeAngle(ship.angle + ship.angVel * dt);

  // Rotate parabolic dish toward nearest unscanned body
  let targetBody = null;
  let targetDist = Infinity;
  let nearestPlanet = null;
  let nearestDist = Infinity;
  for (const planet of system.planets) {
    const d = distHypot(ship.x, ship.y, planet.x, planet.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearestPlanet = planet;
    }
    if (!planet.scanned && d < targetDist) {
      targetDist = d;
      targetBody = planet;
    }
  }
  ship.nearestPlanet = nearestPlanet;
  ship.nearestDist = nearestDist;
  if (targetBody) {
    const desiredDish = Math.atan2(targetBody.y - ship.y, targetBody.x - ship.x);
    ship.dishAngle = normalizeAngle(ship.dishAngle + normalizeAngle(desiredDish - ship.dishAngle) * Math.min(1, dt * 5));
  } else {
    ship.dishAngle = normalizeAngle(ship.dishAngle + dt * 0.6);
  }

  // Gravity & slingshot check
  const { gx, gy } = computeGravityAtPoint(system, ship.x, ship.y);
  ship.vx += gx * dt;
  ship.vy += gy * dt;

  const slingshot = computeSlingshotAssist(ship, system);
  ship.slingshotBoost = slingshot.boost;
  ship.slingshotBodyName = slingshot.bodyName;

  // Main drive thrust and retro-brake
  const canBurn = ship.fuel > 0.05;
  ship.throttle = controls.thrust > 0 && canBurn ? controls.thrust : 0;
  ship.braking = Boolean(controls.brake && canBurn);

  if (ship.throttle > 0) {
    const assistMult = 1 + ship.slingshotBoost;
    const accel = vesselStats.thrustAccel * ship.throttle * assistMult;
    ship.vx += Math.cos(ship.angle) * accel * dt;
    ship.vy += Math.sin(ship.angle) * accel * dt;
    const freeFactor = ship.slingshotBoost > 0 ? 0.45 : 1.0;
    ship.fuel = Math.max(0, ship.fuel - vesselStats.fuelBurnRate * ship.throttle * freeFactor * dt);

    // Spawn visible plasma exhaust plume particles
    if (rng() < 0.85) {
      const tailX = ship.x - Math.cos(ship.angle) * 22;
      const tailY = ship.y - Math.sin(ship.angle) * 22;
      const spread = (rng() - 0.5) * 0.42;
      const ejectSpeed = 115 + rng() * 90;
      ship.particles.push({
        x: tailX,
        y: tailY,
        vx: ship.vx * 0.3 - Math.cos(ship.angle + spread) * ejectSpeed,
        vy: ship.vy * 0.3 - Math.sin(ship.angle + spread) * ejectSpeed,
        life: 0.38 + rng() * 0.24,
        maxLife: 0.62,
        size: 3.2 + rng() * 3.2,
        kind: ship.slingshotBoost > 0 ? 'slingshot' : 'plume',
      });
    }
  } else if (ship.braking) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 4) {
      const decel = Math.min(speed, vesselStats.thrustAccel * 0.82 * dt);
      ship.vx -= (ship.vx / speed) * decel;
      ship.vy -= (ship.vy / speed) * decel;
      ship.fuel = Math.max(0, ship.fuel - vesselStats.fuelBurnRate * 0.48 * dt);
    }
  }

  // Cap extreme orbital speed while preserving true Newtonian drift
  const curSpeed = Math.hypot(ship.vx, ship.vy);
  const maxSpeed = 365;
  if (curSpeed > maxSpeed) {
    ship.vx = (ship.vx / curSpeed) * maxSpeed;
    ship.vy = (ship.vy / curSpeed) * maxSpeed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Soft boundary around system perimeter (1450 units)
  const radial = Math.hypot(ship.x, ship.y);
  if (radial > 1420) {
    const nx = ship.x / radial;
    const ny = ship.y / radial;
    ship.x = nx * 1420;
    ship.y = ny * 1420;
    ship.vx -= nx * 45 * dt;
    ship.vy -= ny * 45 * dt;
  }

  // Star corona danger vs magnetosphere fuel scooping
  let scooping = 0;
  if (radial < system.starRadius + 135 && radial > system.starRadius + 28) {
    scooping += vesselStats.coronaScoopRate;
  }
  if (radial <= system.starRadius + 28) {
    const pushX = ship.x / Math.max(1, radial);
    const pushY = ship.y / Math.max(1, radial);
    ship.vx += pushX * 260 * dt;
    ship.vy += pushY * 260 * dt;
    ship.hull = Math.max(8, ship.hull - 14 * dt);
  }
  for (const shoal of system.shoals) {
    if (distHypot(ship.x, ship.y, shoal.x, shoal.y) < shoal.radius) {
      scooping += vesselStats.coronaScoopRate * 0.85;
    }
  }
  if (system.hasDepot && radial < 235) {
    scooping += 6.5;
    ship.hull = Math.min(vesselStats.maxHull, ship.hull + 5 * dt);
  }
  ship.scoopingRate = scooping;
  if (scooping > 0) {
    ship.fuel = Math.min(vesselStats.maxFuel, ship.fuel + scooping * dt);
  }

  // Record curved historical wake trail
  ship.wakeTimer += dt;
  if (ship.wakeTimer >= 0.07) {
    ship.wakeTimer = 0;
    ship.wakeTrail.push({ x: ship.x, y: ship.y, boost: ship.slingshotBoost > 0 });
    if (ship.wakeTrail.length > 44) ship.wakeTrail.shift();
  }

  // Update exhaust and RCS particles
  for (let i = ship.particles.length - 1; i >= 0; i -= 1) {
    const p = ship.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) ship.particles.splice(i, 1);
  }
}
