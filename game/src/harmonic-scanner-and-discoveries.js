// Harmonic wave scanner, spectral echo returns, and interactive 3-way Discovery Consequence choices.
import { computeMeridianaVesselStats } from './drydock-ship-refits.js';
import { unlockQuietChoirApex } from './sector-atlas-and-routes.js';
import { euclideanDistance } from './seeded-prng.js';

export function emitHarmonicScanWave(gameState) {
  if (gameState.scanCooldownTimer > 0) return false;
  gameState.scanCooldownTimer = gameState.vesselStats.scanCooldown;
  gameState.scanPulses.push({
    x: gameState.ship.x,
    y: gameState.ship.y,
    radius: 30,
    maxRadius: gameState.vesselStats.scanRadius,
    speed: 450,
    alpha: 1,
    hitIds: new Set(),
  });
  return true;
}

export function resolveSpectralScanEchoes(gameState, dt) {
  if (gameState.scanCooldownTimer > 0) {
    gameState.scanCooldownTimer = Math.max(0, gameState.scanCooldownTimer - dt);
  }

  const sys = gameState.currentSystem;
  const events = [];

  for (let i = gameState.scanPulses.length - 1; i >= 0; i -= 1) {
    const pulse = gameState.scanPulses[i];
    pulse.radius += pulse.speed * dt;
    pulse.alpha = Math.max(0, 1 - pulse.radius / pulse.maxRadius);

    for (const planet of sys.planets) {
      if (pulse.hitIds.has(planet.id)) continue;
      const d = euclideanDistance(pulse.x, pulse.y, planet.x, planet.y);
      if (Math.abs(d - pulse.radius) <= 36 || pulse.radius >= d) {
        pulse.hitIds.add(planet.id);
        const firstScan = !planet.scanned;
        planet.scanned = true;

        gameState.scanEchoes.push({
          fromX: planet.x,
          fromY: planet.y,
          planetName: planet.name,
          siteName: planet.siteName,
          fuelYield: planet.fuelYield,
          coreYield: planet.coreYield,
          timer: 4.2,
          maxTimer: 4.2,
          isRelic: Boolean(planet.holdsStele || planet.holdsApexCore),
        });

        if (firstScan) {
          const scanReward = Math.round(planet.dataYield * 0.35);
          gameState.surveyData += scanReward;
          appendDiscoveryLogEntry(gameState, {
            kind: 'scan',
            sol: gameState.solsElapsed,
            title: `Echo Answered: ${planet.name}`,
            location: `${sys.name} · Ring ${sys.ring}`,
            effect: `Pinpointed ${planet.siteName} (+${planet.fuelYield}u Fuel, +${scanReward}b)`,
            highlight: Boolean(planet.holdsStele || planet.holdsApexCore),
          });
          events.push({ type: 'scan_hit', planet, firstScan: true });
        } else {
          events.push({ type: 'scan_hit', planet, firstScan: false });
        }
      }
    }

    if (pulse.radius >= pulse.maxRadius) {
      gameState.scanPulses.splice(i, 1);
    }
  }

  for (let i = gameState.scanEchoes.length - 1; i >= 0; i -= 1) {
    gameState.scanEchoes[i].timer -= dt;
    if (gameState.scanEchoes[i].timer <= 0) {
      gameState.scanEchoes.splice(i, 1);
    }
  }

  if (gameState.discoveryBanner && gameState.discoveryBanner.timer > 0) {
    gameState.discoveryBanner.timer = Math.max(0, gameState.discoveryBanner.timer - dt);
  }

  return events;
}

export function appendDiscoveryLogEntry(gameState, entry) {
  gameState.discoveryLog.unshift({
    id: `log-${gameState.discoveryLog.length + 1}`,
    sol: +entry.sol.toFixed(1),
    kind: entry.kind,
    title: entry.title,
    location: entry.location,
    effect: entry.effect,
    highlight: Boolean(entry.highlight),
  });
  if (gameState.discoveryLog.length > 30) {
    gameState.discoveryLog.length = 30;
  }
}

export function buildDiscoveryDecisionChoices(gameState, planet) {
  const sys = gameState.currentSystem;
  const baseFuel = planet.fuelYield;
  const baseCores = planet.coreYield + gameState.vesselStats.roverBonusCores;
  const baseData = planet.dataYield;

  return {
    planet,
    system: sys,
    title: planet.holdsApexCore
      ? 'APEX DISCOVERY: CHOIR RESONANCE ENGINE'
      : planet.holdsStele
        ? `RELIC EXCAVATED: ${planet.siteName.toUpperCase()}`
        : `ANOMALY EXCAVATED: ${planet.siteName.toUpperCase()}`,
    subtitle: `${planet.name} (${planet.archetype.typeLabel}) · Ring ${sys.ring} (${sys.name})`,
    baseYieldText: `Base Recovery: +${baseFuel}u Cryo-Fuel  ·  +${baseCores} Isotope Cores  ·  +${baseData} Cartography Data`,
    options: [
      {
        slot: 1,
        keyLabel: '[1]',
        title: 'Refine Isotope Slurry for Immediate Endurance',
        tag: 'SURVIVAL & RANGE',
        summary: `Synthesize +26u bonus Cryo-Fuel, repair +18 Hull, and trim future jump burn by 6%.`,
        kind: 'endurance',
      },
      {
        slot: 2,
        keyLabel: '[2]',
        title: 'Decode Tidal Ephemeris & Chart Neighbor Bearings',
        tag: 'ROUTE & SPEED',
        summary: 'Reveals up to 3 uncharted neighbor systems on the Astrolabe Chart and cuts jump Sol transit by 6%.',
        kind: 'ephemeris',
      },
      {
        slot: 3,
        keyLabel: '[3]',
        title: 'Seal Pure Specimen in Observatory Archive',
        tag: 'SCIENCE & SENSORS',
        summary: `Awards +${Math.round(baseData * 0.65)} bonus Cartography Data, +1 Isotope Core, and +45 km scan dish range.`,
        kind: 'archive',
      },
    ],
  };
}

export function applyChosenDiscoveryConsequence(gameState, decisionModal, optionSlot = 2) {
  const { planet, system: sys } = decisionModal;
  let fuelGain = planet.fuelYield;
  let coreGain = planet.coreYield + gameState.vesselStats.roverBonusCores;
  let dataGain = planet.dataYield;
  let consequenceNote = '';

  if (optionSlot === 1) {
    fuelGain += 26;
    gameState.ship.hull = Math.min(gameState.vesselStats.maxHull, gameState.ship.hull + 18);
    gameState.discoveryModifiers.jumpFuelFactor = Math.max(0.64, (gameState.discoveryModifiers.jumpFuelFactor ?? 1) * 0.94);
    consequenceNote = 'Endurance refined: +26u Fuel, +18 Hull, jump burn -6%';
  } else if (optionSlot === 2) {
    let chartedCount = 0;
    for (const candidate of gameState.atlas.systems) {
      if (!candidate.unlocked || candidate.charted) continue;
      if (euclideanDistance(sys.chartX, sys.chartY, candidate.chartX, candidate.chartY) <= 245 && chartedCount < 3) {
        candidate.charted = true;
        chartedCount += 1;
      }
    }
    gameState.discoveryModifiers.jumpSolFactor = Math.max(0.66, (gameState.discoveryModifiers.jumpSolFactor ?? 1) * 0.94);
    consequenceNote = chartedCount > 0
      ? `Charted ${chartedCount} outer systems & jump Sols -6%`
      : 'Tidal current locked: jump Sol transit -6%';
  } else {
    const bonusData = Math.round(planet.dataYield * 0.65);
    dataGain += bonusData;
    coreGain += 1;
    gameState.discoveryModifiers.bonusScanRadius = (gameState.discoveryModifiers.bonusScanRadius ?? 0) + 45;
    consequenceNote = `Specimen archived: +${bonusData}b Data, +1 Core, Scan +45 km`;
  }

  // Check Wayfinder Stele triangulation or Apex Core harmonization
  if (planet.holdsStele && !gameState.stelesFound.has(planet.holdsStele)) {
    gameState.stelesFound.add(planet.holdsStele);
    if (gameState.stelesFound.size >= 3) {
      const apex = unlockQuietChoirApex(gameState.atlas);
      dataGain += 550;
      if (apex) {
        consequenceNote = `3/3 Steles triangulated: ${apex.name} unlocked!`;
      }
    } else {
      consequenceNote = `Wayfinder Stele ${gameState.stelesFound.size}/3 decoded · ${consequenceNote}`;
    }
  } else if (planet.holdsApexCore && !gameState.apexHarmonized) {
    gameState.apexHarmonized = true;
    dataGain += 1400;
    consequenceNote = 'Choir Resonance Engine harmonized! Perihelion Surge stabilized.';
  }

  gameState.vesselStats = computeMeridianaVesselStats(gameState.installedRefits, gameState.discoveryModifiers);
  gameState.ship.fuel = Math.min(gameState.vesselStats.maxFuel, gameState.ship.fuel + fuelGain);
  gameState.isotopeCores += coreGain;
  gameState.surveyData += dataGain;

  appendDiscoveryLogEntry(gameState, {
    kind: planet.holdsStele || planet.holdsApexCore ? 'relic' : 'surface',
    sol: gameState.solsElapsed,
    title: planet.siteName,
    location: `${planet.name} · ${sys.name}`,
    effect: `+${fuelGain}u Fuel, +${coreGain} Cores, +${dataGain}b · ${consequenceNote}`,
    highlight: true,
  });

  gameState.discoveryBanner = {
    title: `DISCOVERY LANDED: ${planet.siteName.toUpperCase()}`,
    yieldText: `+${fuelGain}u Cryo-Fuel   ·   +${coreGain} Isotope Cores   ·   +${dataGain} Cartography Data`,
    consequenceText: consequenceNote,
    timer: 5.0,
    isApex: Boolean(planet.holdsApexCore),
  };

  gameState.pendingDiscoveryModal = null;
}
