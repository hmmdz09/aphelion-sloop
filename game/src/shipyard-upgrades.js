// Drydock ship and Scarab-4 rover upgrades, purchased with Isotope Cores and Cartography Data.

export const SHIPYARD_REFITS = [
  {
    id: 'gimbal_isp',
    slotKey: '1',
    name: 'High-Isp Brass Gimbal',
    target: 'SV Meridiana Drive',
    costCores: 2,
    costData: 220,
    summary: 'Cuts orbital burn and inter-system jump propellant by 24%, +18% thrust.',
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
    target: 'SV Meridiana Hull',
    costCores: 2,
    costData: 180,
    summary: 'Expands max propellant capacity by +45 u and tops up +30 u immediately.',
    apply(stats) {
      stats.maxFuel += 45;
    },
  },
  {
    id: 'harmonic_array',
    slotKey: '3',
    name: 'Long-Baseline Harmonic Dish',
    target: 'Astrolabe Array',
    costCores: 3,
    costData: 300,
    summary: 'Extends active scan wave radius by +55% and decodes faint outer-rim echoes.',
    apply(stats) {
      stats.scanRadius *= 1.55;
      stats.scanCooldown *= 0.75;
      stats.deepEchoUnlocked = true;
    },
  },
  {
    id: 'ramjet_scoop',
    slotKey: '4',
    name: 'Magnetosphere Scoop Sail',
    target: 'Forward Keel Booms',
    costCores: 3,
    costData: 260,
    summary: 'Skims +3.4 u/s propellant from stellar coronas and ionized nebula shoals.',
    apply(stats) {
      stats.coronaScoopRate += 3.4;
    },
  },
  {
    id: 'scarab_core_drill',
    slotKey: '5',
    name: 'Diamond-Tipped Seismic Drill',
    target: 'Scarab-4 Rover',
    costCores: 2,
    costData: 240,
    summary: 'Doubles surface excavation speed and extracts +1 bonus Isotope Core per relic vein.',
    apply(stats) {
      stats.roverDrillSpeed *= 1.9;
      stats.roverBonusCores += 1;
      stats.roverSpeed *= 1.2;
    },
  },
  {
    id: 'perihelion_shield',
    slotKey: '6',
    name: 'Verdigris Ablative Carapace',
    target: 'Hull & Thermal Louvers',
    costCores: 4,
    costData: 380,
    summary: 'Reduces Glass Rift storm hull damage by 70% and cuts jump Sol transit by 22%.',
    apply(stats) {
      stats.stormShielding = 0.7;
      stats.jumpSolMultiplier *= 0.78;
      stats.maxHull += 30;
    },
  },
];

export function computeVesselStats(installedIds, discoveryBonuses) {
  const stats = {
    maxFuel: 120,
    maxHull: 100,
    thrustAccel: 215,
    turnSpeed: 3.3,
    fuelBurnRate: 2.35,
    jumpFuelMultiplier: 1.0,
    jumpSolMultiplier: 1.0,
    scanRadius: 560,
    scanCooldown: 1.6,
    coronaScoopRate: 1.1,
    stormShielding: 0.0,
    roverSpeed: 195,
    roverDrillSpeed: 1.0,
    roverBonusCores: 0,
    deepEchoUnlocked: false,
  };

  for (const refit of SHIPYARD_REFITS) {
    if (installedIds.has(refit.id)) {
      refit.apply(stats);
    }
  }

  if (discoveryBonuses) {
    stats.jumpFuelMultiplier *= discoveryBonuses.jumpFuelFactor ?? 1;
    stats.scanRadius += discoveryBonuses.bonusScanRadius ?? 0;
    stats.coronaScoopRate += discoveryBonuses.bonusScoopRate ?? 0;
  }

  return stats;
}

export function purchaseShipRefit(gameState, refitId) {
  const refit = SHIPYARD_REFITS.find((item) => item.id === refitId);
  if (!refit || gameState.installedRefits.has(refit.id)) return { ok: false, reason: 'Already installed' };
  if (gameState.isotopeCores < refit.costCores || gameState.surveyData < refit.costData) {
    return { ok: false, reason: 'Insufficient Isotope Cores or Survey Data' };
  }

  const prevMaxFuel = gameState.vesselStats.maxFuel;
  const prevMaxHull = gameState.vesselStats.maxHull;

  gameState.isotopeCores -= refit.costCores;
  gameState.surveyData -= refit.costData;
  gameState.installedRefits.add(refit.id);
  gameState.vesselStats = computeVesselStats(gameState.installedRefits, gameState.discoveryBonuses);

  if (gameState.vesselStats.maxFuel > prevMaxFuel) {
    gameState.ship.fuel = Math.min(gameState.vesselStats.maxFuel, gameState.ship.fuel + 30);
  }
  if (gameState.vesselStats.maxHull > prevMaxHull) {
    gameState.ship.hull = Math.min(gameState.vesselStats.maxHull, gameState.ship.hull + 30);
  }

  return { ok: true, refit };
}
