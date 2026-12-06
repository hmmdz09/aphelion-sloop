// Deterministic gameplay staging for ?shot=orbital|surface|chart&seed=N using the real simulation steps.
import { FIXED_DT } from './seeded-rng.js';
import { advanceSystemOrbits } from './sector-generation.js';
import { stepOrbitalFlight } from './ship-physics.js';
import {
  applyDiscoveryConsequence,
  emitHarmonicScanPulse,
  stepScanPulsesAndEchoes,
} from './scanner-and-discoveries.js';
import { generatePlanetSurface, stepSurfaceRover } from './surface-rover.js';
import { purchaseShipRefit } from './shipyard-upgrades.js';

export function stageDeterministicShot(shotName, gameState, executeHyperJump) {
  gameState.screen = 'playing';

  // Simulate an authentic multi-system expedition progression first so HUD & Discovery Log hold real history
  const startSys = gameState.currentSystem;
  emitHarmonicScanPulse(gameState);
  for (let i = 0; i < 95; i += 1) {
    advanceSystemOrbits(startSys, FIXED_DT);
    stepOrbitalFlight(gameState.ship, startSys, gameState.vesselStats, { turn: 0.2, thrust: 1, brake: false }, FIXED_DT, gameState.rng);
    stepScanPulsesAndEchoes(gameState, FIXED_DT);
  }
  if (startSys.planets[1]) {
    startSys.planets[1].scanned = true;
    startSys.planets[1].excavated = true;
    applyDiscoveryConsequence(gameState, startSys.planets[1], 2);
  }

  // Jump outward into Ring II then Ring III using the real jump handler
  const ring2 = gameState.atlas.systems.find((s) => s.id === 'prism-narrows');
  if (ring2) {
    ring2.charted = true;
    executeHyperJump(ring2.id);
    if (ring2.planets[0]) {
      ring2.planets[0].scanned = true;
      ring2.planets[0].excavated = true;
      applyDiscoveryConsequence(gameState, ring2.planets[0], 2);
    }
  }

  // Install two real shipyard refits earned from Isotope Cores & Survey Data
  gameState.isotopeCores += 3;
  gameState.surveyData += 320;
  purchaseShipRefit(gameState, 'cryo_ballast');
  purchaseShipRefit(gameState, 'gimbal_isp');

  const ring3 = gameState.atlas.systems.find((s) => s.id === 'first-canticle');
  if (ring3) {
    ring3.charted = true;
    executeHyperJump(ring3.id);
  }

  if (shotName === 'orbital') {
    const sys = gameState.currentSystem;
    // Frame 3 distinct worlds (Jovian ringworld, cryo-brine world, and Brass Monolith Wayfinder Stele world) + Ion Shoal around open flight corridor
    sys.shoals[0].x = 460;
    sys.shoals[0].y = -130;
    sys.shoals[0].radius = 145;

    sys.planets[0].orbitAngle = -0.38;
    sys.planets[0].orbitRadius = 250;
    if (sys.planets[1]) {
      sys.planets[1].orbitAngle = 0.72;
      sys.planets[1].orbitRadius = 335;
      sys.planets[1].hasRings = false;
    }
    const relicPlanet = sys.planets[sys.planets.length - 1];
    if (relicPlanet) {
      relicPlanet.orbitAngle = 0.08;
      relicPlanet.orbitRadius = 515;
      relicPlanet.scanned = true;
    }
    advanceSystemOrbits(sys, FIXED_DT);

    // Pilot SV Meridiana through open orbital space between the worlds toward Wayfinder Stele I
    gameState.ship.x = 128;
    gameState.ship.y = 112;
    gameState.ship.vx = 104;
    gameState.ship.vy = -76;
    gameState.ship.angle = -0.55;
    gameState.ship.wakeTrail = [];

    for (let step = 0; step < 72; step += 1) {
      advanceSystemOrbits(sys, FIXED_DT);
      const steer = step < 38 ? 0.36 : -0.35;
      stepOrbitalFlight(
        gameState.ship,
        sys,
        gameState.vesselStats,
        { turn: steer, thrust: 1, brake: false },
        FIXED_DT,
        gameState.rng,
      );
      if (step === 34) {
        gameState.scanCooldownTimer = 0;
        emitHarmonicScanPulse(gameState);
      }
      stepScanPulsesAndEchoes(gameState, FIXED_DT);
    }
    gameState.discoveryBanner = null;
    gameState.mode = 'space';
    return;
  }

  if (shotName === 'surface') {
    const frostSys = gameState.atlas.systems.find((s) => s.id === 'frost-astrolabe') || gameState.currentSystem;
    frostSys.charted = true;
    executeHyperJump(frostSys.id);
    const stelePlanet = frostSys.planets[frostSys.planets.length - 1];
    stelePlanet.scanned = true;
    const surface = generatePlanetSurface(stelePlanet, frostSys);
    gameState.activeSurface = surface;
    gameState.mode = 'surface';

    // Excavate outcrop 1, then drive Scarab-4 up to Wayfinder Stele II and fire the Seismic Core Laser
    surface.sites[0].completed = true;
    surface.sites[1].progress = 0.96;
    surface.rover.x = surface.sites[1].x - 36;
    for (let i = 0; i < 18; i += 1) {
      stepSurfaceRover(gameState, surface, { turn: 0, thrust: 0, brake: false, drill: true }, FIXED_DT, gameState.rng);
    }

    surface.rover.x = surface.sites[2].x - 86;
    for (let i = 0; i < 62; i += 1) {
      stepSurfaceRover(
        gameState,
        surface,
        { turn: i < 12 ? 1 : 0, thrust: 0, brake: false, drill: i >= 12 },
        FIXED_DT,
        gameState.rng,
      );
    }
    return;
  }

  if (shotName === 'chart') {
    // Decode all 3 Wayfinder Steles so The Quiet Choir (Apex Vault) unlocks on the Astrolabe Star Chart!
    for (const sys of gameState.atlas.systems) {
      if (sys.steleIndex) {
        sys.charted = true;
        sys.visited = true;
        const relicWorld = sys.planets.find((p) => p.holdsStele);
        if (relicWorld && !relicWorld.excavated) {
          relicWorld.scanned = true;
          relicWorld.excavated = true;
          applyDiscoveryConsequence(gameState, relicWorld, 2);
        }
      }
    }
    const watchSys = gameState.atlas.systems.find((s) => s.id === 'frost-astrolabe');
    if (watchSys) {
      gameState.currentSystem = watchSys;
    }
    gameState.ship.fuel = 96;
    gameState.selectedChartSystemId = 'the-quiet-choir';
    gameState.discoveryBanner = null;
    gameState.mode = 'chart';
  }
}
