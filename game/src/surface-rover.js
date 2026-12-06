// Planetary surface descent, procedural geological terrain, and 6-wheel Scarab-4 rover excavation.
import { clamp, createSeededRandom, randomRange } from './seeded-rng.js';
import { applyDiscoveryConsequence } from './scanner-and-discoveries.js';

export const SURFACE_SPAN = 2200;

export function terrainHeightAt(surface, worldX) {
  const x = clamp(worldX, 0, SURFACE_SPAN);
  let h = 545;
  for (const wave of surface.waves) {
    h += Math.sin(x * wave.freq + wave.phase) * wave.amp;
  }
  // Flatten landing pad zone around x = 280
  const padBlend = clamp(Math.abs(x - 280) / 140, 0, 1);
  return 552 * (1 - padBlend) + h * padBlend;
}

export function terrainSlopeAt(surface, worldX) {
  const h1 = terrainHeightAt(surface, worldX - 8);
  const h2 = terrainHeightAt(surface, worldX + 8);
  return Math.atan2(h2 - h1, 16);
}

export function generatePlanetSurface(planet, system) {
  const rng = createSeededRandom(planet.surfaceSeed);
  const waves = [
    { freq: 0.0042, amp: randomRange(rng, 28, 46), phase: randomRange(rng, 0, 6.28) },
    { freq: 0.0115, amp: randomRange(rng, 12, 24), phase: randomRange(rng, 0, 6.28) },
    { freq: 0.029, amp: randomRange(rng, 4, 10), phase: randomRange(rng, 0, 6.28) },
  ];

  const surface = {
    planet,
    system,
    waves,
    landerX: 280,
    sites: [],
    geysers: [],
    strataRocks: [],
    particles: [],
  };

  // Three distinct surface survey targets rewarding driving east from the SV Meridiana cradle
  const sitePositions = [625, 835, 1055];
  const siteKinds = [
    { label: 'Cryo-Propellant Seam', bonusFuel: 12, bonusData: 65, isPrimary: false },
    { label: 'Crustal Isotope Outcrop', bonusFuel: 6, bonusData: 95, isPrimary: false },
    { label: planet.siteName, bonusFuel: planet.fuelYield, bonusData: planet.dataYield, isPrimary: true },
  ];

  sitePositions.forEach((sx, idx) => {
    const spec = siteKinds[idx];
    surface.sites.push({
      id: `${planet.id}-site-${idx}`,
      index: idx,
      x: sx,
      y: terrainHeightAt(surface, sx),
      label: spec.label,
      isPrimary: spec.isPrimary,
      isRelic: Boolean(spec.isPrimary && (planet.holdsStele || planet.holdsApexCore)),
      progress: 0,
      completed: idx === 2 ? planet.excavated : false,
      bonusFuel: spec.bonusFuel,
      bonusData: spec.bonusData,
    });
  });

  for (let i = 0; i < 5; i += 1) {
    const gx = 480 + i * 330 + randomRange(rng, -55, 55);
    surface.geysers.push({
      x: gx,
      y: terrainHeightAt(surface, gx),
      phase: randomRange(rng, 0, Math.PI * 2),
      cadence: randomRange(rng, 1.8, 3.1),
    });
  }

  for (let i = 0; i < 34; i += 1) {
    const rx = randomRange(rng, 60, SURFACE_SPAN - 60);
    surface.strataRocks.push({
      x: rx,
      y: terrainHeightAt(surface, rx),
      w: randomRange(rng, 14, 42),
      h: randomRange(rng, 10, 34),
      spire: rng() > 0.55,
    });
  }

  surface.rover = {
    x: 340,
    y: terrainHeightAt(surface, 340) - 16,
    vx: 0,
    vy: 0,
    pitch: 0,
    wheelPhase: 0,
    grounded: true,
    battery: 100,
    drilling: false,
    drillTarget: null,
    facing: 1,
    samplesCollected: planet.excavated ? 1 : 0,
  };

  return surface;
}

export function stepSurfaceRover(gameState, surface, controls, dt, rng) {
  const rover = surface.rover;
  const stats = gameState.vesselStats;

  // Horizontal drive
  const move = controls.turn; // A/D or Left/Right drives rover horizontally on surface
  if (move !== 0) {
    rover.facing = move > 0 ? 1 : -1;
    rover.vx = clamp(rover.vx + move * stats.roverSpeed * 3.4 * dt, -stats.roverSpeed, stats.roverSpeed);
  } else {
    rover.vx *= Math.pow(0.02, dt);
  }

  // Jump thrusters (W / Up / Space)
  if (controls.thrust > 0 && rover.grounded && rover.battery > 6) {
    rover.vy = -245;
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

  // Planet gravity
  rover.vy += 430 * dt;
  rover.x = clamp(rover.x + rover.vx * dt, 90, SURFACE_SPAN - 90);
  rover.y += rover.vy * dt;
  rover.wheelPhase += rover.vx * dt * 0.12;

  const groundY = terrainHeightAt(surface, rover.x);
  if (rover.y >= groundY - 16) {
    rover.y = groundY - 16;
    rover.vy = 0;
    rover.grounded = true;
    const targetSlope = terrainSlopeAt(surface, rover.x);
    rover.pitch += (targetSlope - rover.pitch) * Math.min(1, dt * 12);
  } else {
    rover.grounded = false;
    rover.pitch *= Math.pow(0.3, dt);
  }

  // Recharge battery slowly via solar/RTG array when not drilling
  if (!rover.drilling) {
    rover.battery = Math.min(100, rover.battery + 5.5 * dt);
  }

  // Find nearest uncompleted site for seismic core laser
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
  rover.drillTarget = nearestSite && nearestDist <= 135 ? nearestSite : null;

  if (controls.drill && rover.drillTarget && rover.battery > 1) {
    rover.drilling = true;
    rover.battery = Math.max(0, rover.battery - 9 * dt);
    const site = rover.drillTarget;
    site.progress = Math.min(1, site.progress + 0.58 * stats.roverDrillSpeed * dt);

    if (rng() < 0.8) {
      surface.particles.push({
        x: site.x + (rng() - 0.5) * 14,
        y: site.y - 18 - rng() * 14,
        vx: (rng() - 0.5) * 95,
        vy: -55 - rng() * 85,
        life: 0.42,
        color: site.isRelic ? '#f5cb6c' : '#3ed0c4',
        size: 3,
      });
    }

    if (site.progress >= 1 && !site.completed) {
      excavateSurfaceSite(gameState, surface, site);
      events.push({ type: 'site_excavated', site });
    }
  }

  // Update geyser plumes & dust particles
  for (const geyser of surface.geysers) {
    geyser.phase += dt * geyser.cadence;
    if (Math.sin(geyser.phase) > 0.72 && rng() < 0.55) {
      surface.particles.push({
        x: geyser.x + (rng() - 0.5) * 10,
        y: geyser.y - 4,
        vx: (rng() - 0.5) * 26,
        vy: -95 - rng() * 75,
        life: 0.65,
        color: '#88ebe2',
        size: 3.4,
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

export function excavateSurfaceSite(gameState, surface, site) {
  site.completed = true;
  site.progress = 1;
  surface.rover.samplesCollected += 1;

  if (site.isPrimary) {
    surface.planet.excavated = true;
    applyDiscoveryConsequence(gameState, surface.planet, site.index);
  } else {
    gameState.ship.fuel = Math.min(gameState.vesselStats.maxFuel, gameState.ship.fuel + site.bonusFuel);
    gameState.surveyData += site.bonusData;
    if (site.index === 1) gameState.isotopeCores += 1;
    gameState.discoveryBanner = {
      title: `SAMPLE SECURED: ${site.label.toUpperCase()}`,
      planetName: surface.planet.name,
      yieldText: `+${site.bonusFuel} u Cryo-Fuel   ·   +${site.index === 1 ? '1 Isotope Core   ·   +' : ''}${site.bonusData} Survey Data`,
      consequenceText: 'Drive east toward the primary harmonic anomaly to complete planetary survey.',
      timer: 4.0,
      isApex: false,
    };
  }
}
