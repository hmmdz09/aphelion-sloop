// Deterministic scene staging for ?shot=orbital|surface|chart|discovery&seed=N verification renders.
import { computeMeridianaVesselStats } from './drydock-ship-refits.js';
import { unlockQuietChoirApex } from './sector-atlas-and-routes.js';
import { buildDiscoveryDecisionChoices } from './harmonic-scanner-and-discoveries.js';
import { generateLayeredPlanetSurface, sampleTerrainElevation } from './planetary-surface-rover.js';

export function stageGameplayScreenshotScene(gameState, shotName) {
  gameState.screen = 'playing';
  gameState.pendingDiscoveryModal = null;
  gameState.discoveryBanner = null;

  const findSys = (id) => gameState.atlas.systems.find((s) => s.id === id);

  // Shared expedition progress logs so every screenshot shows an authentic ongoing voyage
  const baseLogs = [
    {
      id: 'log-5',
      sol: 14.2,
      kind: 'relic',
      title: 'Wayfinder Stele II',
      location: 'Sextant IV · Frost Sextant',
      effect: '+34u Fuel, +6 Cores, +994b · Charted 3 outer systems & jump Sols -6%',
      highlight: true,
    },
    {
      id: 'log-4',
      sol: 10.8,
      kind: 'relic',
      title: 'Wayfinder Stele I',
      location: 'Canticle IV · Canticle Reach',
      effect: '+58u Fuel, +5 Cores, +814b · Endurance refined: jump burn -6%',
      highlight: true,
    },
    {
      id: 'log-3',
      sol: 7.6,
      kind: 'surface',
      title: 'Ammonia Vortex Skimmer',
      location: 'Prism Prime · Prism Narrows',
      effect: '+40u Fuel, +4 Cores, +492b · Specimen archived: Scan +45 km',
      highlight: false,
    },
    {
      id: 'log-2',
      sol: 4.3,
      kind: 'scan',
      title: 'Salvaged Sable Brass Relay',
      location: 'Sable Lantern · Ring 1',
      effect: 'Recovered +18u Cryo-Fuel & +85b ephemeris telemetry',
      highlight: false,
    },
    {
      id: 'log-1',
      sol: 1.8,
      kind: 'surface',
      title: 'Europa Brine Geyser',
      location: 'Meridian II · Meridian Anchorage',
      effect: '+39u Fuel, +2 Cores, +148b · Refitted High-Isp Brass Gimbal',
      highlight: false,
    },
  ];

  if (shotName === 'surface') {
    const sextant = findSys('frost-astrolabe') || gameState.atlas.systems[16];
    sextant.visited = true;
    sextant.charted = true;
    gameState.currentSystem = sextant;
    gameState.mode = 'surface';
    gameState.solsElapsed = 15.6;
    gameState.elapsedTime = 24.5;
    gameState.isotopeCores = 7;
    gameState.surveyData = 2480;
    gameState.stelesFound = new Set([1]);
    gameState.installedRefits = new Set(['gimbal_isp', 'harmonic_array', 'scarab_seismic_drill']);
    gameState.discoveryModifiers = { jumpFuelFactor: 0.94, jumpSolFactor: 1.0, bonusScanRadius: 45, bonusScoopRate: 0 };
    gameState.vesselStats = computeMeridianaVesselStats(gameState.installedRefits, gameState.discoveryModifiers);
    gameState.ship.fuel = 104;
    gameState.ship.hull = 94;
    gameState.discoveryLog = baseLogs.slice(1);

    const relicWorld = sextant.planets[3];
    relicWorld.scanned = true;
    relicWorld.landed = true;

    const surface = generateLayeredPlanetSurface(relicWorld, sextant);
    // Stage lander, completed seam, Scarab-4 rover, and towering Wayfinder Stele II across the 958px frame
    surface.landerX = 490;
    surface.sites[0].x = 655;
    surface.sites[0].y = sampleTerrainElevation(surface, 655);
    surface.sites[0].completed = true;
    surface.sites[0].progress = 1;

    surface.sites[2].x = 984;
    surface.sites[2].y = sampleTerrainElevation(surface, 984);
    surface.sites[2].completed = false;
    surface.sites[2].progress = 0.68;

    surface.sites[1].x = 1205;
    surface.sites[1].y = sampleTerrainElevation(surface, 1205);

    // Position subterranean pockets cleanly in view beneath the rover and monument
    surface.subsurfacePockets[0].x = 120;
    surface.subsurfacePockets[1].x = 180;
    surface.subsurfacePockets[2].x = 625;
    surface.subsurfacePockets[2].y = sampleTerrainElevation(surface, 625) + 92;
    surface.subsurfacePockets[2].kind = 'aquifer';
    surface.subsurfacePockets[3].x = 865;
    surface.subsurfacePockets[3].y = sampleTerrainElevation(surface, 865) + 104;
    surface.subsurfacePockets[3].kind = 'relic_gear';
    surface.subsurfacePockets[4].x = 1110;
    surface.subsurfacePockets[4].y = sampleTerrainElevation(surface, 1110) + 88;
    surface.subsurfacePockets[4].kind = 'isotope';

    const rx = 866;
    surface.rover.x = rx;
    surface.rover.y = sampleTerrainElevation(surface, rx) - 16;
    surface.rover.facing = 1;
    surface.rover.battery = 86;
    surface.rover.drilling = true;
    surface.rover.drillTarget = surface.sites[2];
    surface.rover.sonarPulse = 0.34;

    // Active laser sparks on Wayfinder Stele II
    for (let i = 0; i < 14; i += 1) {
      surface.particles.push({
        x: 984 - 10 + (i % 5) * 4.5,
        y: surface.sites[2].y - 36 - (i % 4) * 9,
        vx: 0,
        vy: 0,
        life: 0.4,
        color: i % 2 === 0 ? '#fad275' : '#3ed0c4',
        size: 3.4,
      });
    }

    gameState.activeSurface = surface;
    return;
  }

  if (shotName === 'chart') {
    const sextant = findSys('frost-astrolabe') || gameState.atlas.systems[16];
    for (const sys of gameState.atlas.systems) {
      if (sys.ring <= 2) sys.charted = true;
      if (['meridian-anchorage', 'verdigris-shoal', 'glass-cabal', 'first-canticle', 'frost-astrolabe', 'obsidian-keel'].includes(sys.id)) {
        sys.visited = true;
        sys.charted = true;
      }
    }
    gameState.stelesFound = new Set([1, 2, 3]);
    const choir = unlockQuietChoirApex(gameState.atlas);
    if (choir) choir.charted = true;

    gameState.currentSystem = sextant;
    gameState.selectedChartSystemId = choir ? choir.id : gameState.atlas.systems[17].id;
    gameState.mode = 'chart';
    gameState.solsElapsed = 21.4;
    gameState.elapsedTime = 32.0;
    gameState.isotopeCores = 9;
    gameState.surveyData = 3640;
    gameState.installedRefits = new Set(['gimbal_isp', 'harmonic_array', 'scarab_seismic_drill']);
    gameState.discoveryModifiers = { jumpFuelFactor: 0.88, jumpSolFactor: 0.94, bonusScanRadius: 45, bonusScoopRate: 0 };
    gameState.vesselStats = computeMeridianaVesselStats(gameState.installedRefits, gameState.discoveryModifiers);
    gameState.ship.fuel = 114;
    gameState.ship.hull = 92;
    gameState.discoveryLog = baseLogs;
    return;
  }

  if (shotName === 'discovery') {
    const obsidian = findSys('obsidian-keel') || gameState.atlas.systems[17];
    obsidian.visited = true;
    obsidian.charted = true;
    gameState.currentSystem = obsidian;
    gameState.mode = 'surface';
    gameState.solsElapsed = 19.8;
    gameState.elapsedTime = 29.2;
    gameState.isotopeCores = 8;
    gameState.surveyData = 3120;
    gameState.stelesFound = new Set([1, 2]);
    gameState.installedRefits = new Set(['gimbal_isp', 'harmonic_array', 'scarab_seismic_drill']);
    gameState.discoveryModifiers = { jumpFuelFactor: 0.94, jumpSolFactor: 0.94, bonusScanRadius: 45, bonusScoopRate: 0 };
    gameState.vesselStats = computeMeridianaVesselStats(gameState.installedRefits, gameState.discoveryModifiers);
    gameState.ship.fuel = 96;
    gameState.ship.hull = 89;
    gameState.discoveryLog = baseLogs;

    const stelePlanet = obsidian.planets[3];
    stelePlanet.scanned = true;
    stelePlanet.landed = true;
    stelePlanet.excavated = true;

    const surface = generateLayeredPlanetSurface(stelePlanet, obsidian);
    surface.rover.x = 890;
    surface.rover.y = sampleTerrainElevation(surface, 890) - 16;
    gameState.activeSurface = surface;
    gameState.pendingDiscoveryModal = buildDiscoveryDecisionChoices(gameState, stelePlanet);
    return;
  }

  // Default / 'orbital' cover scene: Canticle Reach (Ring III · 3.6x Yield)
  const canticle = findSys('first-canticle') || gameState.atlas.systems[15];
  canticle.visited = true;
  canticle.charted = true;
  gameState.currentSystem = canticle;
  gameState.mode = 'space';
  gameState.solsElapsed = 16.4;
  gameState.elapsedTime = 18.6;
  gameState.isotopeCores = 6;
  gameState.surveyData = 2890;
  gameState.stelesFound = new Set([1, 2]);
  gameState.installedRefits = new Set(['gimbal_isp', 'cryo_ballast', 'harmonic_array']);
  gameState.discoveryModifiers = { jumpFuelFactor: 0.94, jumpSolFactor: 0.94, bonusScanRadius: 45, bonusScoopRate: 0 };
  gameState.vesselStats = computeMeridianaVesselStats(gameState.installedRefits, gameState.discoveryModifiers);

  // Arrange 3 distinct biomes + ionized shoal + derelict relay cleanly around SV Meridiana
  canticle.shoals[0].x = -98;
  canticle.shoals[0].y = -92;
  canticle.shoals[0].radius = 132;
  canticle.shoals[0].hue = 'teal';
  canticle.shoals[1].x = -680;
  canticle.shoals[1].y = 540;

  canticle.derelict.x = 290;
  canticle.derelict.y = 264;
  canticle.derelict.salvaged = false;

  // p0: Ringed Jovian gas giant above-center for active gravity slingshot
  const p0 = canticle.planets[0];
  p0.orbitRadius = 262;
  p0.orbitAngle = -0.72;
  p0.x = 198;
  p0.y = -156;
  p0.scanned = true;
  p0.excavated = false;

  // p1: Subsurface Cryo-Ocean Moon off-screen far orbit so viewport stays crisp
  const p1 = canticle.planets[1];
  p1.x = -620;
  p1.y = -420;
  p1.scanned = true;

  // p2: Volcanic Basalt Caldera world lower-left (uncharted contrast!)
  const p2 = canticle.planets[2];
  p2.orbitRadius = 252;
  p2.x = -52;
  p2.y = 246;
  p2.scanned = false;

  // p3: Ringed Brass Orrery Relic World (STELE 1 · CANTICLE IV) lower-east with clean route & echo separation
  const p3 = canticle.planets[3];
  p3.x = 472;
  p3.y = 142;
  p3.scanned = true;
  p3.excavated = false;

  const ship = gameState.ship;
  ship.x = 182;
  ship.y = 46;
  ship.vx = 112;
  ship.vy = -66;
  ship.angle = -0.18;
  ship.throttle = 1;
  ship.turning = 1;
  ship.fuel = 138;
  ship.hull = 96;
  ship.slipDegrees = 18;
  ship.slingshotBoost = 0.39;
  ship.slingshotBodyName = p0.name;
  ship.nearestPlanet = p0;
  ship.nearestDist = Math.hypot(ship.x - p0.x, ship.y - p0.y);
  ship.waypointPlanetId = p3.id;
  ship.dishAngle = Math.atan2(p3.y - ship.y, p3.x - ship.x);

  // Curved wake ribbon trailing behind SV Meridiana from south-west corona pass
  ship.wakeTrail = [];
  for (let i = 0; i < 28; i += 1) {
    const t = i / 27;
    const wx = -42 + t * 224;
    const wy = 168 - Math.sin(t * 1.35) * 125 + (1 - t) * 8;
    ship.wakeTrail.push({ x: wx, y: wy, boost: i > 16 });
  }

  ship.particles = [];
  for (let i = 0; i < 14; i += 1) {
    ship.particles.push({
      x: ship.x - 32 - i * 5.2,
      y: ship.y + 2 + ((i % 3) - 1) * 3.5,
      vx: -90,
      vy: 12,
      life: 0.45 - i * 0.024,
      maxLife: 0.62,
      size: 4.8 - i * 0.2,
      kind: i % 2 === 0 ? 'slingshot' : 'plume',
    });
  }

  // Active harmonic scan wavefront + answered relic spectral echo box
  gameState.scanCooldownTimer = 0;
  gameState.scanPulses = [
    {
      x: 150,
      y: 58,
      radius: 238,
      maxRadius: gameState.vesselStats.scanRadius,
      speed: 450,
      alpha: 0.72,
      hitIds: new Set([p0.id, p3.id]),
    },
  ];
  gameState.scanEchoes = [
    {
      fromX: p3.x,
      fromY: p3.y,
      planetName: p3.name,
      siteName: p3.siteName,
      fuelYield: p3.fuelYield,
      coreYield: p3.coreYield,
      timer: 3.8,
      maxTimer: 4.2,
      isRelic: true,
    },
  ];

  gameState.discoveryLog = [
    {
      id: 'log-o5',
      sol: 16.3,
      kind: 'scan',
      title: 'Echo Answered: Canticle IV',
      location: 'Canticle Reach · Ring 3',
      effect: 'Pinpointed Wayfinder Stele I (+33u Fuel, +285b)',
      highlight: true,
    },
    ...baseLogs.slice(0, 4),
  ];
}
