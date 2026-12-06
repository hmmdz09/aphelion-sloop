// Main orchestrator for Aphelion Sloop: fixed-step simulation loop, orbital/surface/chart transitions, and ?shot= staging.
import { FIXED_DT, createSeededRandom, distHypot, VIEWPORT_HEIGHT, VIEWPORT_WIDTH } from './seeded-rng.js';
import { advanceSystemOrbits, computeJumpRouteCost, generateSectorAtlas } from './sector-generation.js';
import { createSurveyVessel, stepOrbitalFlight } from './ship-physics.js';
import { computeVesselStats, purchaseShipRefit, SHIPYARD_REFITS } from './shipyard-upgrades.js';
import {
  emitHarmonicScanPulse,
  recordExpeditionDiscovery,
  stepScanPulsesAndEchoes,
} from './scanner-and-discoveries.js';
import { generatePlanetSurface, stepSurfaceRover } from './surface-rover.js';
import { renderOrbitalSpaceScene } from './render-space.js';
import { renderPlanetarySurfaceScene } from './render-surface.js';
import { renderDiegeticHud } from './render-hud-and-chart.js';
import { createControlsManager } from './input-controls.js';
import { createAstrolabeAudio } from './sound-synth.js';
import { stageDeterministicShot } from './shot-staging.js';

const STORAGE_BEST_KEY = 'aphelion-sloop.best-data';
const MAX_FRAME_SEC = 0.25;

function readBestScore() {
  try {
    return Number.parseInt(window.localStorage.getItem(STORAGE_BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function writeBestScore(score) {
  try {
    window.localStorage.setItem(STORAGE_BEST_KEY, String(score));
  } catch {
    // Ignore restricted storage environments.
  }
}

export function createExpeditionState(seed) {
  const rng = createSeededRandom(seed);
  const atlas = generateSectorAtlas(seed);
  const installedRefits = new Set();
  const discoveryBonuses = { jumpFuelFactor: 1, bonusScanRadius: 0, bonusScoopRate: 0 };
  const vesselStats = computeVesselStats(installedRefits, discoveryBonuses);
  const ship = createSurveyVessel();
  ship.fuel = 112;
  ship.hull = vesselStats.maxHull;

  const startSys = atlas.systems[0];
  advanceSystemOrbits(startSys, 0);

  const state = {
    seed,
    rng,
    atlas,
    currentSystem: startSys,
    selectedChartSystemId: atlas.systems[1].id,
    ship,
    installedRefits,
    discoveryBonuses,
    vesselStats,
    mode: 'space', // 'space' | 'surface' | 'chart'
    previousPlayMode: 'space',
    screen: 'title', // 'title' | 'playing' | 'paused' | 'ended'
    activeSurface: null,
    solsElapsed: 0.0,
    maxSols: 54.0,
    elapsedTime: 0,
    isotopeCores: 2,
    surveyData: 120,
    bestScore: readBestScore(),
    stelesFound: new Set(),
    apexHarmonized: false,
    endReasonLabel: '',
    scanCooldownTimer: 0,
    scanPulses: [],
    scanEchoes: [],
    discoveryLog: [],
    discoveryBanner: null,
    audioMuted: false,
  };

  recordExpeditionDiscovery(state, {
    kind: 'scan',
    sol: 0.0,
    title: 'Departure: Meridian Prime',
    location: 'Meridian Anchorage (Ring 1)',
    effect: 'Astrolabe calibrated · 54.0 Sol window open',
    highlight: false,
  });

  return state;
}

export function bootAphelionSurvey() {
  const params = new URLSearchParams(window.location.search);
  const shotParam = params.get('shot');
  const rawSeed = Number.parseInt(params.get('seed') ?? '', 10);
  const initialSeed = Number.isInteger(rawSeed) ? rawSeed : 704291;

  const canvas = document.getElementById('astrolabe-canvas');
  const liveStatus = document.getElementById('live-telemetry');
  const ctx = canvas.getContext('2d');
  const controls = createControlsManager(canvas);
  const audio = createAstrolabeAudio();
  const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let gameState = createExpeditionState(initialSeed);

  function announce(text) {
    if (liveStatus) liveStatus.textContent = text;
  }

  function finishExpedition(reasonLabel) {
    gameState.screen = 'ended';
    gameState.mode = 'space';
    gameState.endReasonLabel = reasonLabel;
    if (gameState.surveyData > gameState.bestScore) {
      gameState.bestScore = gameState.surveyData;
      writeBestScore(gameState.bestScore);
    }
    audio.updateThrusterHum(0);
    announce(`${reasonLabel}. Final Survey Data: ${gameState.surveyData} bits.`);
  }

  function executeHyperJump(targetSystemId) {
    const target = gameState.atlas.systems.find((s) => s.id === targetSystemId);
    if (!target || !target.unlocked || target.id === gameState.currentSystem.id) return false;
    const cost = computeJumpRouteCost(gameState.currentSystem, target, gameState.vesselStats);
    if (!cost.inRange || gameState.ship.fuel < cost.fuelCost) return false;

    gameState.ship.fuel = Math.max(0, gameState.ship.fuel - cost.fuelCost);
    gameState.solsElapsed = +(gameState.solsElapsed + cost.solCost).toFixed(2);
    if (cost.stormDamage > 0) {
      gameState.ship.hull = Math.max(5, gameState.ship.hull - cost.stormDamage);
    }

    const firstVisit = !target.visited;
    target.visited = true;
    target.charted = true;
    gameState.currentSystem = target;
    gameState.activeSurface = null;
    gameState.mode = 'space';
    gameState.scanPulses = [];
    gameState.scanEchoes = [];

    // Arrive outside central star corona with tangential orbital velocity
    gameState.ship.x = -250;
    gameState.ship.y = 140;
    gameState.ship.vx = 36;
    gameState.ship.vy = -52;
    gameState.ship.angle = -0.6;
    gameState.ship.wakeTrail = [];

    if (firstVisit) {
      const bonus = target.ring * 45;
      gameState.surveyData += bonus;
      recordExpeditionDiscovery(gameState, {
        kind: target.isApex ? 'relic' : 'scan',
        sol: gameState.solsElapsed,
        title: `Arrived: ${target.name}`,
        location: `Ring ${target.ring} · ${target.starType}`,
        effect: `-${cost.fuelCost}u Fuel, +${cost.solCost} Sols · +${bonus} Chart Data`,
        highlight: Boolean(target.isApex),
      });
    }

    audio.playDiscoveryChord(Boolean(target.isApex));
    announce(`Hyper-jumped to ${target.name}. Propellant ${Math.round(gameState.ship.fuel)} units.`);

    if (gameState.solsElapsed >= gameState.maxSols) {
      finishExpedition('PERIHELION SURGE REACHED AT SOL 54.0');
    }
    return true;
  }

  function deployOrAscendRover() {
    if (gameState.mode === 'surface') {
      gameState.mode = 'space';
      gameState.activeSurface = null;
      gameState.solsElapsed = +(gameState.solsElapsed + 0.4).toFixed(2);
      announce(`Scarab-4 recovered. SV Meridiana back in orbit around ${gameState.currentSystem.name}.`);
      return;
    }
    if (gameState.mode === 'space' && gameState.ship.nearestPlanet) {
      const planet = gameState.ship.nearestPlanet;
      if (gameState.ship.nearestDist <= planet.radius + 95) {
        planet.scanned = true;
        planet.landed = true;
        gameState.activeSurface = generatePlanetSurface(planet, gameState.currentSystem);
        gameState.mode = 'surface';
        gameState.solsElapsed = +(gameState.solsElapsed + 0.5).toFixed(2);
        audio.updateThrusterHum(0);
        audio.playScanPingEcho(2);
        announce(`Landed on ${planet.name}. Drive Scarab-4 east with D or Right Arrow and hold Space to drill.`);
      }
    }
  }

  function processQueuedActions() {
    const actions = controls.drainActions();
    for (const act of actions) {
      audio.ensureContext();

      if (act.type === 'toggle_mute') {
        gameState.audioMuted = audio.toggleMute();
        announce(gameState.audioMuted ? 'Audio muted.' : 'Audio enabled.');
        continue;
      }

      if (gameState.screen === 'title') {
        if (act.type === 'confirm' || act.type === 'canvas_click') {
          gameState.screen = 'playing';
          announce('Survey expedition underway. Press E to pulse-scan nearby worlds.');
        }
        continue;
      }

      if (gameState.screen === 'ended') {
        if (act.type === 'restart_if_over' || act.type === 'confirm') {
          gameState = createExpeditionState((gameState.seed + 137) >>> 0);
          gameState.screen = 'playing';
          announce('New expedition launched.');
        }
        continue;
      }

      if (act.type === 'pause_or_close') {
        if (gameState.mode === 'chart') {
          gameState.mode = gameState.previousPlayMode || 'space';
          announce('Closed sector chart.');
        } else if (gameState.screen === 'playing') {
          gameState.screen = 'paused';
          audio.updateThrusterHum(0);
          announce('Expedition paused.');
        } else if (gameState.screen === 'paused') {
          gameState.screen = 'playing';
          announce('Expedition resumed.');
        }
        continue;
      }

      if (gameState.screen === 'paused') {
        if (act.type === 'confirm') {
          gameState.screen = 'playing';
          announce('Expedition resumed.');
        }
        continue;
      }

      // Active gameplay actions
      if (act.type === 'toggle_chart') {
        if (gameState.mode === 'chart') {
          gameState.mode = gameState.previousPlayMode || 'space';
          announce('Returned to live vessel view.');
        } else {
          gameState.previousPlayMode = gameState.mode;
          gameState.mode = 'chart';
          audio.updateThrusterHum(0);
          announce('Opened Glass Shoals Astrolabe Chart and Drydock Refits.');
        }
      } else if (act.type === 'scan') {
        if (gameState.mode === 'space' && emitHarmonicScanPulse(gameState)) {
          audio.playScanPingEcho(1);
          announce('Harmonic scan pulse emitted.');
        }
      } else if (act.type === 'land_or_ascend') {
        deployOrAscendRover();
      } else if (act.type === 'select_chart_system') {
        gameState.selectedChartSystemId = act.systemId;
        const sys = gameState.atlas.systems.find((s) => s.id === act.systemId);
        if (sys) announce(`Selected ${sys.name}, Ring ${sys.ring}.`);
      } else if (act.type === 'execute_jump' || (act.type === 'confirm' && gameState.mode === 'chart')) {
        const targetId = act.systemId || gameState.selectedChartSystemId;
        executeHyperJump(targetId);
      } else if (act.type === 'buy_refit') {
        const res = purchaseShipRefit(gameState, act.refitId);
        if (res.ok) {
          audio.playDiscoveryChord(false);
          announce(`Installed ${res.refit.name}.`);
        }
      } else if (act.type === 'digit' && gameState.mode === 'chart') {
        const refit = SHIPYARD_REFITS[act.slot - 1];
        if (refit) {
          const res = purchaseShipRefit(gameState, refit.id);
          if (res.ok) {
            audio.playDiscoveryChord(false);
            announce(`Installed ${res.refit.name}.`);
          }
        }
      } else if (act.type === 'canvas_click' && gameState.mode === 'space' && act.x < VIEWPORT_WIDTH - 310) {
        // Click in orbital viewport turns ship toward clicked bearing or lands if clicking current close planet
        const camCenterX = (VIEWPORT_WIDTH - 310) * 0.5;
        const camCenterY = VIEWPORT_HEIGHT * 0.51;
        const worldX = gameState.ship.x + (act.x - camCenterX);
        const worldY = gameState.ship.y + (act.y - camCenterY);
        if (
          gameState.ship.nearestPlanet
          && distHypot(worldX, worldY, gameState.ship.nearestPlanet.x, gameState.ship.nearestPlanet.y) <= gameState.ship.nearestPlanet.radius + 28
          && gameState.ship.nearestDist <= gameState.ship.nearestPlanet.radius + 95
        ) {
          deployOrAscendRover();
        } else {
          gameState.ship.angle = Math.atan2(worldY - gameState.ship.y, worldX - gameState.ship.x);
        }
      }
    }
  }

  function stepSimulation(dt) {
    gameState.elapsedTime += dt;

    if (gameState.screen === 'title') {
      if (!prefersReducedMotion) {
        advanceSystemOrbits(gameState.currentSystem, dt * 0.5);
      }
      return;
    }
    if (gameState.screen !== 'playing') return;

    const cont = controls.readContinuous();

    if (gameState.mode === 'space') {
      advanceSystemOrbits(gameState.currentSystem, dt);
      stepOrbitalFlight(gameState.ship, gameState.currentSystem, gameState.vesselStats, cont, dt, gameState.rng);
      audio.updateThrusterHum(gameState.ship.throttle);

      const scanEvents = stepScanPulsesAndEchoes(gameState, dt);
      for (const ev of scanEvents) {
        if (ev.firstScan) audio.playScanPingEcho(2);
      }

      // Advance Perihelion Sol clock slowly while maneuvering in orbit
      gameState.solsElapsed = +(gameState.solsElapsed + dt * 0.085).toFixed(3);
    } else if (gameState.mode === 'surface' && gameState.activeSurface) {
      const surfEvents = stepSurfaceRover(gameState, gameState.activeSurface, cont, dt, gameState.rng);
      for (const ev of surfEvents) {
        if (ev.type === 'site_excavated') {
          audio.playDiscoveryChord(Boolean(ev.site.isRelic));
          announce(`Excavated ${ev.site.label}.`);
        }
      }
      if (gameState.discoveryBanner && gameState.discoveryBanner.timer > 0) {
        gameState.discoveryBanner.timer = Math.max(0, gameState.discoveryBanner.timer - dt);
      }
      gameState.solsElapsed = +(gameState.solsElapsed + dt * 0.055).toFixed(3);
    }

    // Check victory / end conditions
    if (gameState.apexHarmonized && gameState.mode === 'space') {
      finishExpedition('APEX VICTORY: THE QUIET CHOIR HARMONIZED');
    } else if (gameState.solsElapsed >= gameState.maxSols) {
      finishExpedition('PERIHELION SURGE SWEPT THE GLASS SHOALS');
    } else if (gameState.ship.fuel <= 0.02 && gameState.ship.scoopingRate <= 0 && Math.hypot(gameState.ship.vx, gameState.ship.vy) < 8) {
      finishExpedition('PROPELLANT DEPLETED IN DEEP ORBIT');
    }
  }

  function renderFrame() {
    const regions = [];
    ctx.clearRect(0, 0, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

    if (gameState.mode === 'surface' && gameState.activeSurface) {
      renderPlanetarySurfaceScene(ctx, gameState);
    } else {
      renderOrbitalSpaceScene(ctx, gameState);
    }

    renderDiegeticHud(ctx, gameState, controls.pointer, regions);
    controls.setInteractiveRegions(regions);
  }

  // Deterministic screenshot staging path (?shot=orbital|surface|chart&seed=7)
  if (shotParam) {
    stageDeterministicShot(shotParam, gameState, executeHyperJump);
    let framesPainted = 0;
    function paintShotFrame() {
      renderFrame();
      framesPainted += 1;
      if (framesPainted < 2) {
        requestAnimationFrame(paintShotFrame);
      } else {
        window.__shotReady = true;
      }
    }
    requestAnimationFrame(paintShotFrame);
    return;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && gameState.screen === 'playing') {
      gameState.screen = 'paused';
      audio.updateThrusterHum(0);
      announce('Expedition paused while tab is inactive.');
    }
  });

  let accumulator = 0;
  let lastNow = performance.now();
  function animationLoop(now) {
    requestAnimationFrame(animationLoop);
    const frameSec = Math.min((now - lastNow) / 1000, MAX_FRAME_SEC);
    lastNow = now;
    accumulator += frameSec;

    processQueuedActions();
    while (accumulator >= FIXED_DT) {
      stepSimulation(FIXED_DT);
      accumulator -= FIXED_DT;
    }
    renderFrame();
  }

  requestAnimationFrame(animationLoop);
}

bootAphelionSurvey();
