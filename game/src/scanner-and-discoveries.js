// Active harmonic wave scanner, answered echo returns, and discovery log consequences that reshape routes.
import { computeVesselStats } from './shipyard-upgrades.js';
import { unlockHiddenApexSystem } from './sector-generation.js';
import { distHypot } from './seeded-rng.js';

const CONSEQUENCE_CATALOG = [
  {
    tag: 'Route Unlocked',
    detail: 'Charted outer jump bearings to neighboring stars.',
    apply(state, sys) {
      let revealed = 0;
      for (const candidate of state.atlas.systems) {
        if (!candidate.unlocked || candidate.charted) continue;
        const d = distHypot(sys.chartX, sys.chartY, candidate.chartX, candidate.chartY);
        if (d <= 265) {
          candidate.charted = true;
          revealed += 1;
        }
      }
      return revealed > 0 ? `Charted ${revealed} neighbor system(s)` : '+25 Survey Data bonus';
    },
  },
  {
    tag: 'Trimmed Burn',
    detail: 'Tidal ephemeris table cuts jump propellant by 6%.',
    apply(state) {
      state.discoveryBonuses.jumpFuelFactor = Math.max(0.68, (state.discoveryBonuses.jumpFuelFactor ?? 1) * 0.94);
      state.vesselStats = computeVesselStats(state.installedRefits, state.discoveryBonuses);
      return 'Jump fuel burn -6%';
    },
  },
  {
    tag: 'Dish Calibration',
    detail: 'Crustal piezoelectric sample widens scan pulse +45 km.',
    apply(state) {
      state.discoveryBonuses.bonusScanRadius = (state.discoveryBonuses.bonusScanRadius ?? 0) + 45;
      state.vesselStats = computeVesselStats(state.installedRefits, state.discoveryBonuses);
      return 'Scan range +45 km';
    },
  },
  {
    tag: 'Corona Skim',
    detail: 'Ionized brine catalyst boosts scoop intake +0.45 u/s.',
    apply(state) {
      state.discoveryBonuses.bonusScoopRate = +( (state.discoveryBonuses.bonusScoopRate ?? 0) + 0.45 ).toFixed(2);
      state.vesselStats = computeVesselStats(state.installedRefits, state.discoveryBonuses);
      return 'Corona scoop +0.45 u/s';
    },
  },
];

export function emitHarmonicScanPulse(gameState) {
  if (gameState.scanCooldownTimer > 0) return false;
  gameState.scanCooldownTimer = gameState.vesselStats.scanCooldown;
  gameState.scanPulses.push({
    x: gameState.ship.x,
    y: gameState.ship.y,
    radius: 26,
    maxRadius: gameState.vesselStats.scanRadius,
    speed: 440,
    alpha: 1,
    hitIds: new Set(),
  });
  return true;
}

export function stepScanPulsesAndEchoes(gameState, dt) {
  if (gameState.scanCooldownTimer > 0) {
    gameState.scanCooldownTimer = Math.max(0, gameState.scanCooldownTimer - dt);
  }

  const system = gameState.currentSystem;
  const events = [];

  for (let i = gameState.scanPulses.length - 1; i >= 0; i -= 1) {
    const pulse = gameState.scanPulses[i];
    pulse.radius += pulse.speed * dt;
    pulse.alpha = Math.max(0, 1 - pulse.radius / pulse.maxRadius);

    for (const planet of system.planets) {
      if (pulse.hitIds.has(planet.id)) continue;
      const d = distHypot(pulse.x, pulse.y, planet.x, planet.y);
      if (Math.abs(d - pulse.radius) <= 34 || pulse.radius >= d) {
        pulse.hitIds.add(planet.id);
        const firstScan = !planet.scanned;
        planet.scanned = true;

        // Spawn answered echo arc returning from planet to ship
        gameState.scanEchoes.push({
          fromX: planet.x,
          fromY: planet.y,
          planetId: planet.id,
          label: `${planet.name}: ${planet.siteName} (+${planet.fuelYield}u Fuel, +${planet.coreYield} Core)`,
          timer: 3.4,
          maxTimer: 3.4,
          isRelic: Boolean(planet.holdsStele || planet.holdsApexCore),
        });

        if (firstScan) {
          const scanReward = Math.round(planet.dataYield * 0.35);
          gameState.surveyData += scanReward;
          recordExpeditionDiscovery(gameState, {
            kind: 'scan',
            sol: gameState.solsElapsed,
            title: `Echo: ${planet.name}`,
            location: `${system.name} (Ring ${system.ring})`,
            effect: `Located ${planet.siteName} · +${scanReward} Data`,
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

export function recordExpeditionDiscovery(gameState, entry) {
  gameState.discoveryLog.unshift({
    id: `log-${gameState.discoveryLog.length + 1}`,
    sol: +entry.sol.toFixed(1),
    kind: entry.kind,
    title: entry.title,
    location: entry.location,
    effect: entry.effect,
    highlight: Boolean(entry.highlight),
  });
  if (gameState.discoveryLog.length > 28) {
    gameState.discoveryLog.length = 28;
  }
}

export function applyDiscoveryConsequence(gameState, planet, siteIndex = 0) {
  const sys = gameState.currentSystem;
  let consequenceLine = '';
  let bannerSubtitle = '';

  if (planet.holdsStele && !gameState.stelesFound.has(planet.holdsStele)) {
    gameState.stelesFound.add(planet.holdsStele);
    const count = gameState.stelesFound.size;
    if (count >= 3) {
      const apex = unlockHiddenApexSystem(gameState.atlas);
      consequenceLine = apex
        ? `Triangulation complete: ${apex.name} unlocked on chart!`
        : 'All 3 Wayfinder Steles harmonized (+500 Data)';
      bannerSubtitle = consequenceLine;
      gameState.surveyData += 500;
    } else {
      // Also chart outer-rim systems so the player has a clear next bearing
      CONSEQUENCE_CATALOG[0].apply(gameState, sys);
      consequenceLine = `Wayfinder Stele ${count}/3 decoded (${3 - count} left for Apex Vault)`;
      bannerSubtitle = consequenceLine;
    }
  } else if (planet.holdsApexCore && !gameState.apexHarmonized) {
    gameState.apexHarmonized = true;
    gameState.surveyData += 1200;
    consequenceLine = 'Choir Resonance Engine harmonized! Tidal surge stabilized.';
    bannerSubtitle = consequenceLine;
  } else {
    const rule = CONSEQUENCE_CATALOG[(sys.ring + siteIndex) % CONSEQUENCE_CATALOG.length];
    const outcome = rule.apply(gameState, sys);
    consequenceLine = `${rule.tag}: ${outcome}`;
    bannerSubtitle = `${rule.detail} (${outcome})`;
  }

  const fuelGain = planet.fuelYield;
  const coreGain = planet.coreYield + gameState.vesselStats.roverBonusCores;
  const dataGain = planet.dataYield;

  gameState.ship.fuel = Math.min(gameState.vesselStats.maxFuel, gameState.ship.fuel + fuelGain);
  gameState.isotopeCores += coreGain;
  gameState.surveyData += dataGain;

  recordExpeditionDiscovery(gameState, {
    kind: planet.holdsStele || planet.holdsApexCore ? 'relic' : 'surface',
    sol: gameState.solsElapsed,
    title: `${planet.siteName}`,
    location: `${planet.name} · ${sys.name}`,
    effect: `+${fuelGain}u Fuel, +${coreGain} Cores, +${dataGain} Data · ${consequenceLine}`,
    highlight: true,
  });

  gameState.discoveryBanner = {
    title: `DISCOVERY LANDED: ${planet.siteName.toUpperCase()}`,
    planetName: `${planet.name} (${planet.archetype.typeLabel})`,
    yieldText: `+${fuelGain} u Cryo-Fuel   ·   +${coreGain} Isotope Cores   ·   +${dataGain} Survey Data`,
    consequenceText: bannerSubtitle,
    timer: 5.5,
    isApex: Boolean(planet.holdsApexCore),
  };

  return { fuelGain, coreGain, dataGain, consequenceLine };
}
