// Keel Drydock upgrades for SV Meridiana and the Scarab-4 surface rover.

export const DRYDOCK_REFIT_MODULES = [
  {
    id: 'gimbal_isp',
    slotKey: '1',
    name: 'High-Isp Brass Gimbal',
    subsystem: 'SV Meridiana Drive',
    costCores: 2,
    costData: 200,
    summary: 'Cuts orbital burn and jump propellant by 24% while boosting thrust +18%.',
    apply(stats) {
      stats.thrustAccel *= 1.18;
      stats.fuelBurnRate *= 0.76;
      stats.jumpFuelMultiplier *= 0.76;
    },
  },
  {
    id: 'cryo_ballast',
    slotKey: '2',
    name: 'Reserve Cryo-Propellant Tank',
    subsystem: 'Port & Starboard Keel',
    costCores: 2,
    costData: 170,
    summary: 'Adds +50 u propellant capacity and transfers +35 u reserve fuel immediately.',
    apply(stats) {
      stats.maxFuel += 50;
    },
  },
  {
    id: 'harmonic_array',
    slotKey: '3',
    name: 'Long-Baseline Harmonic Dish',
    subsystem: 'Astrolabe Sensor Mast',
    costCores: 3,
    costData: 280,
    summary: 'Widens active scan wave radius by +55% and locks onto faint outer-rim relics.',
    apply(stats) {
      stats.scanRadius *= 1.55;
      stats.scanCooldown *= 0.74;
      stats.deepEchoUnlocked = true;
    },
  },
  {
    id: 'ramjet_scoop',
    slotKey: '4',
    name: 'Magnetosphere Scoop Sail',
    subsystem: 'Forward Outrigger Booms',
    costCores: 3,
    costData: 250,
    summary: 'Skims +3.6 u/s cryo-propellant from stellar coronas and ionized shoal clouds.',
    apply(stats) {
      stats.coronaScoopRate += 3.6;
    },
  },
  {
    id: 'scarab_seismic_drill',
    slotKey: '5',
    name: 'Subsurface Seismic Sonar & Drill',
    subsystem: 'Scarab-4 Surface Rover',
    costCores: 2,
    costData: 230,
    summary: 'Reveals buried crystal caverns, doubles laser drill rate, and adds +1 Core per vein.',
    apply(stats) {
      stats.roverDrillSpeed *= 1.95;
      stats.roverBonusCores += 1;
      stats.roverSpeed *= 1.22;
      stats.subsurfaceSonar = true;
    },
  },
  {
    id: 'perihelion_carapace',
    slotKey: '6',
    name: 'Verdigris Thermal Carapace',
    subsystem: 'Hull & Storm Louvers',
    costCores: 4,
    costData: 360,
    summary: 'Blocks 72% of Ion Rift and Perihelion Surge hull heat and trims jump Sols by 22%.',
    apply(stats) {
      stats.stormShielding = 0.72;
      stats.jumpSolMultiplier *= 0.78;
      stats.maxHull += 30;
    },
  },
];

export function computeMeridianaVesselStats(installedIds, discoveryModifiers) {
  const stats = {
    maxFuel: 125,
    maxHull: 100,
    thrustAccel: 225,
    turnSpeed: 3.4,
    fuelBurnRate: 2.2,
    jumpFuelMultiplier: 1.0,
    jumpSolMultiplier: 1.0,
    scanRadius: 590,
    scanCooldown: 1.45,
    coronaScoopRate: 1.25,
    stormShielding: 0.0,
    roverSpeed: 205,
    roverDrillSpeed: 1.05,
    roverBonusCores: 0,
    subsurfaceSonar: true,
    deepEchoUnlocked: false,
  };

  for (const mod of DRYDOCK_REFIT_MODULES) {
    if (installedIds.has(mod.id)) {
      mod.apply(stats);
    }
  }

  if (discoveryModifiers) {
    stats.jumpFuelMultiplier *= discoveryModifiers.jumpFuelFactor ?? 1;
    stats.jumpSolMultiplier *= discoveryModifiers.jumpSolFactor ?? 1;
    stats.scanRadius += discoveryModifiers.bonusScanRadius ?? 0;
    stats.coronaScoopRate += discoveryModifiers.bonusScoopRate ?? 0;
  }

  return stats;
}

export function installDrydockRefit(gameState, refitId) {
  const mod = DRYDOCK_REFIT_MODULES.find((item) => item.id === refitId);
  if (!mod || gameState.installedRefits.has(mod.id)) {
    return { ok: false, reason: 'Module already fitted' };
  }
  if (gameState.isotopeCores < mod.costCores || gameState.surveyData < mod.costData) {
    return { ok: false, reason: 'Insufficient Isotope Cores or Survey Data' };
  }

  const prevMaxFuel = gameState.vesselStats.maxFuel;
  const prevMaxHull = gameState.vesselStats.maxHull;

  gameState.isotopeCores -= mod.costCores;
  gameState.surveyData -= mod.costData;
  gameState.installedRefits.add(mod.id);
  gameState.vesselStats = computeMeridianaVesselStats(gameState.installedRefits, gameState.discoveryModifiers);

  if (gameState.vesselStats.maxFuel > prevMaxFuel) {
    gameState.ship.fuel = Math.min(gameState.vesselStats.maxFuel, gameState.ship.fuel + 35);
  }
  if (gameState.vesselStats.maxHull > prevMaxHull) {
    gameState.ship.hull = Math.min(gameState.vesselStats.maxHull, gameState.ship.hull + 30);
  }

  return { ok: true, refit: mod };
}
