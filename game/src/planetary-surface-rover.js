// Planetary surface descent, subterranean seismic strata, and 6-wheel Scarab-4 rover excavation.
import { clampValue, createDeterministicRandom, randBetween } from './seeded-prng.js';
import { buildDiscoveryDecisionChoices } from './harmonic-scanner-and-discoveries.js';

export const SURFACE_WORLD_SPAN = 2200;

export function sampleTerrainElevation(surface, worldX) {
  const x = clampValue(worldX, 0, SURFACE_WORLD_SPAN);
  let h = 492;
  for (const w of surface.waves) {
    h += Math.sin(x * w.freq + w.phase) * w.amp;
  }
  // Smooth landing shelf around SV Meridiana cradle at x = 270
  const padWeight = clampValue(Math.abs(x - 270) / 135, 0, 1);
  return 502 * (1 - padWeight) + h * padWeight;
}

export function sampleTerrainSlope(surface, worldX) {
  const h1 = sampleTerrainElevation(surface, worldX - 8);
  const h2 = sampleTerrainElevation(surface, worldX + 8);
  return Math.atan2(h2 - h1, 16);
}

export function generateLayeredPlanetSurface(planet, system) {
  const rng = createDeterministicRandom(planet.surfaceSeed);
  const waves = [
    { freq: 0.0044, amp: randBetween(rng, 24, 42), phase: randBetween(rng, 0, 6.28) },
    { freq: 0.012, amp: randBetween(rng, 10, 22), phase: randBetween(rng, 0, 6.28) },
    { freq: 0.028, amp: randBetween(rng, 4, 9), phase: randBetween(rng, 0, 6.28) },
  ];

  const surface = {
    planet,
    system,
    waves,
    landerX: 270,
    sites: [],
    geysers: [],
    canyonSpires: [],
    subsurfacePockets: [],
    particles: [],
  };

  // Three surface survey sites framed cleanly along the eastward expedition path
  const siteCoords = [520, 745, 980];
  const siteSpecs = [
    { label: 'Cryo-Propellant Seam', bonusFuel: 14, bonusData: 75, isPrimary: false },
    { label: 'Crustal Isotope Vein', bonusFuel: 8, bonusData: 110, isPrimary: false },
    { label: planet.siteName, bonusFuel: planet.fuelYield, bonusData: planet.dataYield, isPrimary: true },
  ];

  siteCoords.forEach((sx, idx) => {
    const spec = siteSpecs[idx];
    surface.sites.push({
      id: `${planet.id}-site-${idx}`,
      index: idx,
      x: sx,
      y: sampleTerrainElevation(surface, sx),
      label: spec.label,
      isPrimary: spec.isPrimary,
      isRelic: Boolean(spec.isPrimary && (planet.holdsStele || planet.holdsApexCore)),
      progress: 0,
      completed: idx === 2 ? planet.excavated : false,
      bonusFuel: spec.bonusFuel,
      bonusData: spec.bonusData,
    });
  });

  // Subsurface seismic pockets (buried cryo-aquifers, magma chambers, relic astrolabe gears)
  for (let i = 0; i < 9; i += 1) {
    const px = 160 + i * 215 + randBetween(rng, -40, 40);
    const groundY = sampleTerrainElevation(surface, px);
    surface.subsurfacePockets.push({
      x: px,
      y: groundY + 72 + randBetween(rng, 12, 95),
      rx: randBetween(rng, 42, 86),
      ry: randBetween(rng, 16, 30),
      kind: i % 3 === 0 ? 'aquifer' : i % 3 === 1 ? 'isotope' : 'relic_gear',
    });
  }

  for (let i = 0; i < 6; i += 1) {
    const gx = 390 + i * 265 + randBetween(rng, -45, 45);
    surface.geysers.push({
      x: gx,
      y: sampleTerrainElevation(surface, gx),
      phase: randBetween(rng, 0, Math.PI * 2),
      cadence: randBetween(rng, 1.9, 3.2),
    });
  }

  for (let i = 0; i < 38; i += 1) {
    const rx = randBetween(rng, 60, SURFACE_WORLD_SPAN - 60);
    surface.canyonSpires.push({
      x: rx,
      y: sampleTerrainElevation(surface, rx),
      w: randBetween(rng, 16, 44),
      h: randBetween(rng, 18, 54),
      crystalline: i % 3 === 0,
    });
  }

  surface.rover = {
    x: 335,
    y: sampleTerrainElevation(surface, 335) - 16,
    vx: 0,
    vy: 0,
    pitch: 0,
    wheelPhase: 0,
    grounded: true,
    battery: 100,
    drilling: false,
    drillTarget: null,
    sonarPulse: 0,
    facing: 1,
  };

  return surface;
}

export function stepScarabSurfaceRover(gameState, surface, controls, dt, rng) {
  const rover = surface.rover;
  const stats = gameState.vesselStats;

  const move = controls.turn;
  if (move !== 0) {
    rover.facing = move > 0 ? 1 : -1;
    rover.vx = clampValue(rover.vx + move * stats.roverSpeed * 3.5 * dt, -stats.roverSpeed, stats.roverSpeed);
  } else {
    rover.vx *= Math.pow(0.02, dt);
  }

  if (controls.thrust > 0 && rover.grounded && rover.battery > 6) {
    rover.vy = -248;
    rover.grounded = false;
    rover.battery = Math.max(0, rover.battery - 5);
    for (let k = 0; k < 6; k += 1) {
      surface.particles.push({
        x: rover.x + (rng() - 0.5) * 20,
        y: rover.y + 12,
        vx: (rng() - 0.5) * 70,
        vy: 50 + rng() * 60,
        life: 0.45,
        color: '#ef6445',
        size: 3.5,
      });
    }
  }

  rover.vy += 430 * dt;
  rover.x = clampValue(rover.x + rover.vx * dt, 90, SURFACE_WORLD_SPAN - 90);
  rover.y += rover.vy * dt;
  rover.wheelPhase += rover.vx * dt * 0.12;
  rover.sonarPulse = (rover.sonarPulse + dt * 0.85) % 1;

  const groundY = sampleTerrainElevation(surface, rover.x);
  if (rover.y >= groundY - 16) {
    rover.y = groundY - 16;
    rover.vy = 0;
    rover.grounded = true;
    const slope = sampleTerrainSlope(surface, rover.x);
    rover.pitch += (slope - rover.pitch) * Math.min(1, dt * 12);
  } else {
    rover.grounded = false;
    rover.pitch *= Math.pow(0.3, dt);
  }

  if (!rover.drilling) {
    rover.battery = Math.min(100, rover.battery + 6.0 * dt);
  }

  let nearestSite = null;
  let nearestDist = Infinity;
  for (const site of surface.sites) {
    if (site.completed) continue;
    const d = Math.abs(site.x - rover.x);
    if (d < nearestDist) {
      nearestDist = d;
      nearestSite = site;
    }
  }

  const events = [];
  rover.drilling = false;
  rover.drillTarget = nearestSite && nearestDist <= 140 ? nearestSite : null;

  if (controls.drill && rover.drillTarget && rover.battery > 1) {
    rover.drilling = true;
    rover.battery = Math.max(0, rover.battery - 8.5 * dt);
    const site = rover.drillTarget;
    site.progress = Math.min(1, site.progress + 0.62 * stats.roverDrillSpeed * dt);

    if (rng() < 0.85) {
      surface.particles.push({
        x: site.x + (rng() - 0.5) * 16,
        y: site.y - 22 - rng() * 18,
        vx: (rng() - 0.5) * 105,
        vy: -60 - rng() * 90,
        life: 0.45,
        color: site.isRelic ? '#fad275' : '#3ed0c4',
        size: 3.2,
      });
    }

    if (site.progress >= 1 && !site.completed) {
      fireSeismicCoreLaser(gameState, surface, site);
      events.push({ type: 'site_excavated', site });
    }
  }

  for (const geyser of surface.geysers) {
    geyser.phase += dt * geyser.cadence;
    if (Math.sin(geyser.phase) > 0.68 && rng() < 0.6) {
      surface.particles.push({
        x: geyser.x + (rng() - 0.5) * 11,
        y: geyser.y - 4,
        vx: (rng() - 0.5) * 28,
        vy: -105 - rng() * 80,
        life: 0.72,
        color: '#88ebe2',
        size: 3.6,
      });
    }
  }

  for (let i = surface.particles.length - 1; i >= 0; i -= 1) {
    const p = surface.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) surface.particles.splice(i, 1);
  }

  return events;
}

export function fireSeismicCoreLaser(gameState, surface, site) {
  site.completed = true;
  site.progress = 1;

  if (site.isPrimary) {
    surface.planet.excavated = true;
    // Open the interactive 3-way Discovery Consequence Modal so the player chooses how this find changes the voyage!
    gameState.pendingDiscoveryModal = buildDiscoveryDecisionChoices(gameState, surface.planet);
  } else {
    gameState.ship.fuel = Math.min(gameState.vesselStats.maxFuel, gameState.ship.fuel + site.bonusFuel);
    gameState.surveyData += site.bonusData;
    if (site.index === 1) gameState.isotopeCores += 1;
    gameState.discoveryBanner = {
      title: `VEIN EXTRACTED: ${site.label.toUpperCase()}`,
      yieldText: `+${site.bonusFuel}u Cryo-Fuel   ·   +${site.index === 1 ? '1 Isotope Core   ·   +' : ''}${site.bonusData} Cartography Data`,
      consequenceText: 'Subsurface sonar locked onto primary monument east. Drive forward & drill.',
      timer: 4.5,
      isApex: false,
    };
  }
}
