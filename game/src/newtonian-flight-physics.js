// Newtonian orbital flight, slip-angle telemetry, gravity slingshots, corona scooping, and derelict salvage.
import { clampValue, euclideanDistance, wrapAngleRadians } from './seeded-prng.js';

export function createMeridianaVessel() {
  return {
    x: -290,
    y: 118,
    vx: 42,
    vy: -46,
    angle: -0.54,
    angVel: 0,
    throttle: 0,
    turning: 0,
    braking: false,
    fuel: 118,
    hull: 100,
    scoopingRate: 0,
    slingshotBoost: 0,
    slingshotBodyName: '',
    slipDegrees: 0,
    nearestPlanet: null,
    nearestDist: Infinity,
    waypointPlanetId: null,
    dishAngle: 0,
    wakeTrail: [],
    wakeTimer: 0,
    particles: [],
  };
}

export function computePlanetaryGravityWells(system, px, py) {
  let gx = 0;
  let gy = 0;
  const starDist = Math.max(95, Math.hypot(px, py));
  const starPull = 520000 / (starDist * starDist);
  gx += (-px / starDist) * starPull;
  gy += (-py / starDist) * starPull;

  for (const planet of system.planets) {
    const dx = planet.x - px;
    const dy = planet.y - py;
    const d = Math.max(planet.radius + 22, Math.hypot(dx, dy));
    if (d < 470) {
      const pull = (planet.mass * 5.0) / (d * d);
      gx += (dx / d) * pull;
      gy += (dy / d) * pull;
    }
  }
  return { gx, gy };
}

export function computeSlingshotDeltaVAssist(ship, system) {
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed < 32) return { boost: 0, bodyName: '' };
  for (const planet of system.planets) {
    const dx = ship.x - planet.x;
    const dy = ship.y - planet.y;
    const d = Math.hypot(dx, dy);
    if (d >= planet.radius + 24 && d <= planet.radius + 135) {
      const rx = dx / d;
      const ry = dy / d;
      const vxNorm = ship.vx / speed;
      const vyNorm = ship.vy / speed;
      const tangential = Math.abs(rx * vyNorm - ry * vxNorm);
      if (tangential > 0.52) {
        return { boost: +(0.24 + 0.2 * tangential).toFixed(2), bodyName: planet.name };
      }
    }
  }
  return { boost: 0, bodyName: '' };
}

export function predictCurvedDriftTrajectory(ship, system, steps = 24, stepSec = 0.14) {
  const pts = [];
  let px = ship.x;
  let py = ship.y;
  let pvx = ship.vx;
  let pvy = ship.vy;
  for (let i = 0; i < steps; i += 1) {
    const { gx, gy } = computePlanetaryGravityWells(system, px, py);
    pvx += gx * stepSec;
    pvy += gy * stepSec;
    px += pvx * stepSec;
    py += pvy * stepSec;
    pts.push({ x: px, y: py });
  }
  return pts;
}

export function stepNewtonianOrbitalFlight(ship, system, vesselStats, controls, dt, rng) {
  const turnInput = controls.turn;
  ship.turning = turnInput;
  if (turnInput !== 0) {
    ship.angVel = clampValue(
      ship.angVel + turnInput * vesselStats.turnSpeed * 3.9 * dt,
      -vesselStats.turnSpeed,
      vesselStats.turnSpeed,
    );
  } else {
    ship.angVel *= Math.pow(0.04, dt);
  }
  ship.angle = wrapAngleRadians(ship.angle + ship.angVel * dt);

  let unscannedBody = null;
  let unscannedDist = Infinity;
  let nearestPlanet = null;
  let nearestDist = Infinity;
  for (const planet of system.planets) {
    const d = euclideanDistance(ship.x, ship.y, planet.x, planet.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearestPlanet = planet;
    }
    if (!planet.scanned && d < unscannedDist) {
      unscannedDist = d;
      unscannedBody = planet;
    }
  }
  ship.nearestPlanet = nearestPlanet;
  ship.nearestDist = nearestDist;

  const dishTarget = unscannedBody || nearestPlanet;
  if (dishTarget) {
    const desired = Math.atan2(dishTarget.y - ship.y, dishTarget.x - ship.x);
    ship.dishAngle = wrapAngleRadians(ship.dishAngle + wrapAngleRadians(desired - ship.dishAngle) * Math.min(1, dt * 5.5));
  }

  const { gx, gy } = computePlanetaryGravityWells(system, ship.x, ship.y);
  ship.vx += gx * dt;
  ship.vy += gy * dt;

  const slingshot = computeSlingshotDeltaVAssist(ship, system);
  ship.slingshotBoost = slingshot.boost;
  ship.slingshotBodyName = slingshot.bodyName;

  const canBurn = ship.fuel > 0.05;
  ship.throttle = controls.thrust > 0 && canBurn ? controls.thrust : 0;
  ship.braking = Boolean(controls.brake && canBurn);

  if (ship.throttle > 0) {
    const assistMult = 1 + ship.slingshotBoost;
    const accel = vesselStats.thrustAccel * ship.throttle * assistMult;
    ship.vx += Math.cos(ship.angle) * accel * dt;
    ship.vy += Math.sin(ship.angle) * accel * dt;
    const burnDiscount = ship.slingshotBoost > 0 ? 0.45 : 1.0;
    ship.fuel = Math.max(0, ship.fuel - vesselStats.fuelBurnRate * ship.throttle * burnDiscount * dt);

    if (rng() < 0.9) {
      const tailX = ship.x - Math.cos(ship.angle) * 26;
      const tailY = ship.y - Math.sin(ship.angle) * 26;
      const spread = (rng() - 0.5) * 0.4;
      const ejectSpeed = 120 + rng() * 95;
      ship.particles.push({
        x: tailX,
        y: tailY,
        vx: ship.vx * 0.28 - Math.cos(ship.angle + spread) * ejectSpeed,
        vy: ship.vy * 0.28 - Math.sin(ship.angle + spread) * ejectSpeed,
        life: 0.42 + rng() * 0.24,
        maxLife: 0.66,
        size: 3.6 + rng() * 3.4,
        kind: ship.slingshotBoost > 0 ? 'slingshot' : 'plume',
      });
    }
  } else if (ship.braking) {
    const spd = Math.hypot(ship.vx, ship.vy);
    if (spd > 4) {
      const decel = Math.min(spd, vesselStats.thrustAccel * 0.85 * dt);
      ship.vx -= (ship.vx / spd) * decel;
      ship.vy -= (ship.vy / spd) * decel;
      ship.fuel = Math.max(0, ship.fuel - vesselStats.fuelBurnRate * 0.45 * dt);
    }
  }

  const curSpeed = Math.hypot(ship.vx, ship.vy);
  if (curSpeed > 370) {
    ship.vx = (ship.vx / curSpeed) * 370;
    ship.vy = (ship.vy / curSpeed) * 370;
  }

  if (curSpeed > 12) {
    const velAngle = Math.atan2(ship.vy, ship.vx);
    ship.slipDegrees = Math.round(Math.abs(wrapAngleRadians(ship.angle - velAngle)) * (180 / Math.PI));
  } else {
    ship.slipDegrees = 0;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  const radial = Math.hypot(ship.x, ship.y);
  if (radial > 1420) {
    const nx = ship.x / radial;
    const ny = ship.y / radial;
    ship.x = nx * 1420;
    ship.y = ny * 1420;
    ship.vx -= nx * 48 * dt;
    ship.vy -= ny * 48 * dt;
  }

  let scooping = 0;
  if (radial < system.starRadius + 140 && radial > system.starRadius + 28) {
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
    if (euclideanDistance(ship.x, ship.y, shoal.x, shoal.y) < shoal.radius) {
      scooping += vesselStats.coronaScoopRate * 0.9;
    }
  }
  if (system.hasDepot && radial < 235) {
    scooping += 6.8;
    ship.hull = Math.min(vesselStats.maxHull, ship.hull + 6 * dt);
  }
  ship.scoopingRate = scooping;
  if (scooping > 0) {
    ship.fuel = Math.min(vesselStats.maxFuel, ship.fuel + scooping * dt);
  }

  // Automatic derelict relay salvage on close pass
  let salvagedDerelict = null;
  if (system.derelict && !system.derelict.salvaged) {
    if (euclideanDistance(ship.x, ship.y, system.derelict.x, system.derelict.y) < 58) {
      system.derelict.salvaged = true;
      ship.fuel = Math.min(vesselStats.maxFuel, ship.fuel + system.derelict.fuelBonus);
      salvagedDerelict = system.derelict;
    }
  }

  ship.wakeTimer += dt;
  if (ship.wakeTimer >= 0.055) {
    ship.wakeTimer = 0;
    ship.wakeTrail.push({ x: ship.x, y: ship.y, boost: ship.slingshotBoost > 0 });
    if (ship.wakeTrail.length > 56) ship.wakeTrail.shift();
  }

  for (let i = ship.particles.length - 1; i >= 0; i -= 1) {
    const p = ship.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) ship.particles.splice(i, 1);
  }

  return salvagedDerelict;
}
