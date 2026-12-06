// Entry point wiring SV Meridiana orbital flight, Scarab-4 surface excavation, 24-system Astrolabe chart, and 3-way relic choices.
import { CANVAS_HEIGHT, CANVAS_WIDTH, SIM_STEP_SEC, createDeterministicRandom, euclideanDistance } from './seeded-prng.js';
import { DRYDOCK_REFIT_MODULES, computeMeridianaVesselStats, installDrydockRefit } from './drydock-ship-refits.js';
import {
  computePerihelionSurgeRadius,
  evaluateRouteFuelAndSolTradeoff,
  generateGlassShoalsAtlas,
  stepSystemCelestialOrbits,
} from './sector-atlas-and-routes.js';
import { createMeridianaVessel, stepNewtonianOrbitalFlight } from './newtonian-flight-physics.js';
import {
  appendDiscoveryLogEntry,
  applyChosenDiscoveryConsequence,
  emitHarmonicScanWave,
  resolveSpectralScanEchoes,
} from './harmonic-scanner-and-discoveries.js';
import { fireSeismicCoreLaser, generateLayeredPlanetSurface, stepScarabSurfaceRover } from './planetary-surface-rover.js';
import { renderOrbitalSpaceViewport } from './render-orbital-space.js';
import { renderPlanetarySurfaceViewport } from './render-planetary-surface.js';
import { renderObservatoryHud } from './render-astrolabe-hud.js';
import { createExpeditionInputController } from './keyboard-and-pointer-input.js';
import { createProceduralSpaceAudio } from './web-audio-synthesizer.js';
import { stageGameplayScreenshotScene } from './deterministic-shot-staging.js';

const STORAGE_KEY_BEST = 'meridiana_glass_shoals_best_v2';

function loadBestCartographyScore() {
  try {
    return Number(window.localStorage.getItem(STORAGE_KEY_BEST)) || 0;
  } catch {
    return 0;
  }
}

function saveBestCartographyScore(score) {
  try {
    const prev = loadBestCartographyScore();
    if (score > prev) {
      window.localStorage.setItem(STORAGE_KEY_BEST, String(score));
      return score;
    }
    return prev;
  } catch {
    return score;
  }
}

function createExpeditionState(seed = 7, bestScore = 0) {
  const atlas = generateGlassShoalsAtlas(seed);
  const startSystem = atlas.systems[0];
  const installedRefits = new Set();
  const discoveryModifiers = {
    jumpFuelFactor: 1.0,
    jumpSolFactor: 1.0,
    bonusScanRadius: 0,
    bonusScoopRate: 0,
  };
  const vesselStats = computeMeridianaVesselStats(installedRefits, discoveryModifiers);
  const ship = createMeridianaVessel();
  ship.fuel = 118;
  ship.hull = vesselStats.maxHull;

  // Pick nearest reachable neighbor on the Astrolabe chart as initial preview target
  const neighbor = atlas.systems.find((s) => s.id === 'sable-lantern') || atlas.systems[1];

  const state = {
    seed,
    rng: createDeterministicRandom(seed ^ 0x2468ace0),
    screen: 'title',
    mode: 'space',
    previousFlightMode: 'space',
    atlas,
    currentSystem: startSystem,
    selectedChartSystemId: neighbor.id,
    surfaceCache: new Map(),
    activeSurface: null,
    ship,
    installedRefits,
    discoveryModifiers,
    vesselStats,
    isotopeCores: 2,
    surveyData: 180,
    bestScore,
    stelesFound: new Set(),
    apexHarmonized: false,
    solsElapsed: 0.0,
    maxSols: 54.0,
    elapsedTime: 0.0,
    scanCooldownTimer: 0.0,
    scanPulses: [],
    scanEchoes: [],
    discoveryLog: [],
    discoveryBanner: null,
    pendingDiscoveryModal: null,
    audioMuted: false,
    endReasonLabel: '',
  };

  appendDiscoveryLogEntry(state, {
    kind: 'scan',
    sol: 0.0,
    title: 'Meridian Anchorage Departure',
    location: 'Meridian Anchorage · Ring 1',
    effect: 'Astrolabe calibrated. Scan [E], land Scarab-4 [F], outrun the Surge [M].',
    highlight: false,
  });

  return state;
}

const canvas = document.getElementById('astrolabe-canvas');
const liveTelemetryEl = document.getElementById('live-telemetry');
const ctx = canvas.getContext('2d');
const input = createExpeditionInputController(canvas);
const audio = createProceduralSpaceAudio();

let lastAnnouncedTelemetry = '';
function syncAccessibleTelemetry() {
  if (!liveTelemetryEl) return;
  const modalTag = gameState.pendingDiscoveryModal
    ? ` | Relic Decision Open: ${gameState.pendingDiscoveryModal.title}`
    : '';
  const summary = `Screen: ${gameState.screen} | Mode: ${gameState.mode} | System: ${gameState.currentSystem.name} | Fuel: ${Math.round(gameState.ship.fuel)}u | Sol: ${gameState.solsElapsed.toFixed(1)}/${gameState.maxSols} | Data: ${gameState.surveyData}b | Steles: ${gameState.stelesFound.size}/3 | Audio: ${gameState.audioMuted ? 'off' : 'on'}${modalTag}`;
  if (summary !== lastAnnouncedTelemetry) {
    lastAnnouncedTelemetry = summary;
    liveTelemetryEl.textContent = summary;
  }
}

const urlParams = new URLSearchParams(window.location.search);
const shotParam = urlParams.get('shot');
const seedParam = urlParams.has('seed') ? Number(urlParams.get('seed')) || 7 : 7;

let gameState = createExpeditionState(seedParam, loadBestCartographyScore());

function triggerScanOrSurfacePulse() {
  if (gameState.mode === 'space') {
    if (emitHarmonicScanWave(gameState)) {
      audio.playScanPingEcho(1);
    }
  } else if (gameState.mode === 'surface' && gameState.activeSurface) {
    const { rover } = gameState.activeSurface;
    if (rover.drillTarget && !rover.drillTarget.completed) {
      rover.drillTarget.progress = Math.min(1, rover.drillTarget.progress + 0.36);
      audio.playScanPingEcho(1.3);
      if (rover.drillTarget.progress >= 1) {
        fireSeismicCoreLaser(gameState, gameState.activeSurface, rover.drillTarget);
        audio.playDiscoveryChord(Boolean(rover.drillTarget.isRelic));
      }
    }
  }
}

function landOrAscendVessel() {
  if (gameState.mode === 'space') {
    const planet = gameState.ship.nearestPlanet;
    if (!planet || gameState.ship.nearestDist > planet.radius + 102) return;
    planet.scanned = true;
    const firstTouchdown = !planet.landed;
    planet.landed = true;

    let surface = gameState.surfaceCache.get(planet.id);
    if (!surface) {
      surface = generateLayeredPlanetSurface(planet, gameState.currentSystem);
      gameState.surfaceCache.set(planet.id, surface);
    }
    gameState.activeSurface = surface;
    gameState.mode = 'surface';
    gameState.ship.vx = 0;
    gameState.ship.vy = 0;
    gameState.ship.throttle = 0;
    audio.updateThrusterHum(0);
    audio.playScanPingEcho(0.8);

    if (firstTouchdown) {
      gameState.surveyData += 45;
      appendDiscoveryLogEntry(gameState, {
        kind: 'surface',
        sol: gameState.solsElapsed,
        title: `Touchdown: ${planet.name}`,
        location: `${gameState.currentSystem.name} · ${planet.archetype.typeLabel}`,
        effect: `Scarab-4 deployed near ${planet.siteName} (+45b survey bonus)`,
        highlight: false,
      });
    }
  } else if (gameState.mode === 'surface' && gameState.activeSurface) {
    const planet = gameState.activeSurface.planet;
    const angleOut = Math.atan2(planet.y, planet.x);
    gameState.ship.x = planet.x + Math.cos(angleOut) * (planet.radius + 54);
    gameState.ship.y = planet.y + Math.sin(angleOut) * (planet.radius + 54);
    gameState.ship.vx = Math.cos(angleOut) * 28;
    gameState.ship.vy = Math.sin(angleOut) * 28;
    gameState.ship.angle = angleOut;
    gameState.mode = 'space';
    audio.playScanPingEcho(1.1);
  }
}

function executeHyperJump(targetSystemId) {
  const targetSys = gameState.atlas.systems.find((s) => s.id === targetSystemId);
  if (!targetSys || !targetSys.unlocked || targetSys.id === gameState.currentSystem.id) return;

  const surgeRad = computePerihelionSurgeRadius(gameState.solsElapsed, gameState.maxSols);
  const route = evaluateRouteFuelAndSolTradeoff(gameState.currentSystem, targetSys, gameState.vesselStats, surgeRad);
  if (!route.inRange || gameState.ship.fuel < route.fuelCost) return;

  gameState.ship.fuel = Math.max(0, gameState.ship.fuel - route.fuelCost);
  gameState.solsElapsed = +(gameState.solsElapsed + route.solCost).toFixed(2);
  if (route.stormDamage > 0) {
    gameState.ship.hull = Math.max(0, gameState.ship.hull - route.stormDamage);
  }

  const firstVisit = !targetSys.visited;
  targetSys.visited = true;
  targetSys.charted = true;
  gameState.currentSystem = targetSys;
  gameState.mode = 'space';
  gameState.activeSurface = null;
  gameState.scanPulses = [];
  gameState.scanEchoes = [];

  const ship = gameState.ship;
  ship.x = -275;
  ship.y = 112;
  ship.vx = 48;
  ship.vy = -42;
  ship.angle = -0.48;
  ship.waypointPlanetId = null;
  ship.wakeTrail = [];
  ship.particles = [];

  // Select next neighbor on chart for convenience
  const nextCandidate = gameState.atlas.systems.find(
    (s) => s.unlocked && s.id !== targetSys.id && !s.visited
  );
  if (nextCandidate) {
    gameState.selectedChartSystemId = nextCandidate.id;
  }

  if (firstVisit) {
    const chartBonus = 65 * targetSys.ring;
    gameState.surveyData += chartBonus;
    appendDiscoveryLogEntry(gameState, {
      kind: targetSys.isApex ? 'relic' : 'scan',
      sol: gameState.solsElapsed,
      title: `Arrived: ${targetSys.name}`,
      location: `Ring ${targetSys.ring} · ${targetSys.starType}`,
      effect: `Burned ${route.fuelCost}u Fuel, +${route.solCost} Sols · +${chartBonus}b chart bonus`,
      highlight: Boolean(targetSys.isApex || targetSys.steleIndex),
    });
  }

  audio.playDiscoveryChord(Boolean(targetSys.isApex));
  checkExpeditionEndConditions();
}

function checkExpeditionEndConditions() {
  if (gameState.screen === 'ended') return;
  if (gameState.ship.hull <= 0) {
    concludeExpedition('VESSEL HULL BREACHED BY PERIHELION STORM');
    return;
  }
  if (gameState.solsElapsed >= gameState.maxSols) {
    concludeExpedition('54.0 SOL PERIHELION SURGE WINDOW COMPLETE');
    return;
  }
  if (
    gameState.mode === 'space'
    && gameState.ship.fuel <= 0.05
    && gameState.ship.scoopingRate <= 0
    && Math.hypot(gameState.ship.vx, gameState.ship.vy) < 6
  ) {
    concludeExpedition('CRYO-PROPELLANT EXHAUSTED IN DEEP ORBIT');
  }
}

function concludeExpedition(reasonLabel) {
  gameState.screen = 'ended';
  gameState.endReasonLabel = reasonLabel;
  gameState.bestScore = saveBestCartographyScore(gameState.surveyData);
  audio.updateThrusterHum(0);
}

function handleSpaceWorldClick(canvasX, canvasY, isRightClick) {
  if (canvasX > 958 || canvasY < 62 || canvasY > 742) return;
  const worldX = gameState.ship.x + (canvasX - 479);
  const worldY = gameState.ship.y + (canvasY - 402);

  for (const planet of gameState.currentSystem.planets) {
    if (euclideanDistance(worldX, worldY, planet.x, planet.y) <= planet.radius + 32) {
      gameState.ship.waypointPlanetId = planet.id;
      audio.playScanPingEcho(1.15);
      return;
    }
  }

  if (!isRightClick) {
    triggerScanOrSurfacePulse();
  }
}

function processQueuedActions(actions) {
  for (const act of actions) {
    audio.ensureContext();

    if (act.type === 'toggle_mute') {
      gameState.audioMuted = audio.toggleMute();
      continue;
    }

    if (gameState.screen === 'title') {
      if (act.type === 'confirm' || act.type === 'canvas_click' || act.type === 'scan') {
        gameState.screen = 'playing';
        audio.playDiscoveryChord(false);
      }
      continue;
    }

    if (gameState.screen === 'ended') {
      if (act.type === 'restart_if_over' || act.type === 'confirm') {
        const nextSeed = (gameState.seed + 13) >>> 0;
        gameState = createExpeditionState(nextSeed, gameState.bestScore);
        gameState.screen = 'playing';
        gameState.audioMuted = audio.isMuted();
      }
      continue;
    }

    // Priority 1: Interactive 3-Way Discovery Consequence Modal
    if (gameState.pendingDiscoveryModal) {
      if (act.type === 'resolve_discovery_choice') {
        applyChosenDiscoveryConsequence(gameState, gameState.pendingDiscoveryModal, act.slot);
        gameState.bestScore = saveBestCartographyScore(gameState.surveyData);
        audio.playDiscoveryChord(true);
      } else if (act.type === 'digit' && act.slot >= 1 && act.slot <= 3) {
        applyChosenDiscoveryConsequence(gameState, gameState.pendingDiscoveryModal, act.slot);
        gameState.bestScore = saveBestCartographyScore(gameState.surveyData);
        audio.playDiscoveryChord(true);
      } else if (act.type === 'confirm') {
        applyChosenDiscoveryConsequence(gameState, gameState.pendingDiscoveryModal, 2);
        gameState.bestScore = saveBestCartographyScore(gameState.surveyData);
        audio.playDiscoveryChord(true);
      }
      continue;
    }

    if (act.type === 'pause_or_close') {
      if (gameState.mode === 'chart') {
        gameState.mode = gameState.previousFlightMode || 'space';
      } else {
        gameState.screen = gameState.screen === 'paused' ? 'playing' : 'paused';
        if (gameState.screen === 'paused') audio.updateThrusterHum(0);
      }
      continue;
    }

    if (gameState.screen === 'paused') {
      if (act.type === 'confirm') gameState.screen = 'playing';
      continue;
    }

    if (act.type === 'toggle_chart') {
      if (gameState.mode === 'chart') {
        gameState.mode = gameState.previousFlightMode || 'space';
      } else {
        gameState.previousFlightMode = gameState.mode;
        gameState.mode = 'chart';
        audio.updateThrusterHum(0);
      }
      continue;
    }

    if (gameState.mode === 'chart') {
      if (act.type === 'select_chart_system') {
        if (gameState.selectedChartSystemId === act.systemId && act.systemId !== gameState.currentSystem.id) {
          executeHyperJump(act.systemId);
        } else {
          gameState.selectedChartSystemId = act.systemId;
          audio.playScanPingEcho(0.9);
        }
      } else if (act.type === 'execute_jump') {
        executeHyperJump(act.systemId);
      } else if (act.type === 'confirm' && gameState.selectedChartSystemId) {
        executeHyperJump(gameState.selectedChartSystemId);
      } else if (act.type === 'buy_refit') {
        const res = installDrydockRefit(gameState, act.refitId);
        if (res.ok) {
          audio.playDiscoveryChord(false);
          appendDiscoveryLogEntry(gameState, {
            kind: 'surface',
            sol: gameState.solsElapsed,
            title: `Refit: ${res.refit.name}`,
            location: 'Keel Drydock Bay',
            effect: res.refit.summary,
            highlight: false,
          });
        }
      } else if (act.type === 'digit') {
        const mod = DRYDOCK_REFIT_MODULES[act.slot - 1];
        if (mod) {
          const res = installDrydockRefit(gameState, mod.id);
          if (res.ok) audio.playDiscoveryChord(false);
        }
      }
      continue;
    }

    // Active Space or Surface flight controls
    if (act.type === 'scan') {
      triggerScanOrSurfacePulse();
    } else if (act.type === 'land_or_ascend') {
      landOrAscendVessel();
    } else if (act.type === 'right_click' && gameState.mode === 'space') {
      handleSpaceWorldClick(act.x, act.y, true);
    } else if (act.type === 'canvas_click' && gameState.mode === 'space') {
      handleSpaceWorldClick(act.x, act.y, false);
    }
  }
}

function stepSimulation(dt) {
  if (gameState.screen !== 'playing' || gameState.pendingDiscoveryModal || gameState.mode === 'chart') {
    audio.updateThrusterHum(0);
    return;
  }

  gameState.elapsedTime += dt;
  gameState.solsElapsed = +(gameState.solsElapsed + dt * 0.045).toFixed(4);
  const controls = input.readContinuous();

  if (gameState.mode === 'space') {
    stepSystemCelestialOrbits(gameState.currentSystem, dt);
    const salvaged = stepNewtonianOrbitalFlight(
      gameState.ship,
      gameState.currentSystem,
      gameState.vesselStats,
      controls,
      dt,
      gameState.rng,
    );
    audio.updateThrusterHum(gameState.ship.throttle);

    if (salvaged) {
      gameState.surveyData += salvaged.dataBonus;
      appendDiscoveryLogEntry(gameState, {
        kind: 'scan',
        sol: gameState.solsElapsed,
        title: `Salvaged ${salvaged.name}`,
        location: `${gameState.currentSystem.name} · Ring ${gameState.currentSystem.ring}`,
        effect: `Recovered +${salvaged.fuelBonus}u Cryo-Fuel & +${salvaged.dataBonus}b relay log`,
        highlight: true,
      });
      gameState.discoveryBanner = {
        title: `DERELICT SALVAGED: ${salvaged.name.toUpperCase()}`,
        yieldText: `+${salvaged.fuelBonus}u Cryo-Fuel   ·   +${salvaged.dataBonus} Cartography Data`,
        consequenceText: 'Ancient relay telemetry integrated into ship astrolabe.',
        timer: 4.2,
        isApex: false,
      };
      audio.playDiscoveryChord(false);
    }

    const scanEvents = resolveSpectralScanEchoes(gameState, dt);
    for (const ev of scanEvents) {
      if (ev.firstScan) {
        audio.playScanPingEcho(ev.planet.holdsStele ? 1.8 : 1.2);
      }
    }
  } else if (gameState.mode === 'surface' && gameState.activeSurface) {
    const surfaceEvents = stepScarabSurfaceRover(
      gameState,
      gameState.activeSurface,
      controls,
      dt,
      gameState.rng,
    );
    audio.updateThrusterHum(gameState.activeSurface.rover.drilling ? 0.55 : Math.abs(controls.turn) * 0.25);
    if (gameState.discoveryBanner && gameState.discoveryBanner.timer > 0) {
      gameState.discoveryBanner.timer = Math.max(0, gameState.discoveryBanner.timer - dt);
    }
    for (const ev of surfaceEvents) {
      if (ev.type === 'site_excavated') {
        audio.playDiscoveryChord(Boolean(ev.site.isRelic));
      }
    }
  }

  checkExpeditionEndConditions();
}

function renderFrame() {
  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const interactiveRegions = [];

  if (gameState.mode === 'surface' && gameState.activeSurface) {
    renderPlanetarySurfaceViewport(ctx, gameState);
  } else {
    renderOrbitalSpaceViewport(ctx, gameState);
  }

  renderObservatoryHud(ctx, gameState, input.pointer, interactiveRegions);
  input.setInteractiveRegions(interactiveRegions);
  syncAccessibleTelemetry();
}

// Deterministic verification screenshot hook (?shot=orbital|surface|chart|discovery&seed=7)
if (shotParam) {
  stageGameplayScreenshotScene(gameState, shotParam);
  renderFrame();
  requestAnimationFrame(() => {
    renderFrame();
    window.__shotReady = true;
  });
} else {
  let lastTimestamp = performance.now();
  let accumulator = 0;

  function animationLoop(now) {
    const frameDelta = Math.min(0.1, Math.max(0, (now - lastTimestamp) / 1000));
    lastTimestamp = now;

    processQueuedActions(input.drainActions());
    accumulator += frameDelta;
    while (accumulator >= SIM_STEP_SEC) {
      stepSimulation(SIM_STEP_SEC);
      accumulator -= SIM_STEP_SEC;
    }

    renderFrame();
    requestAnimationFrame(animationLoop);
  }

  renderFrame();
  requestAnimationFrame(animationLoop);
}
