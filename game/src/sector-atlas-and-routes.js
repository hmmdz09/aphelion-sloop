// 24-system Glass Shoals sector atlas across 4 concentric hazard/reward rings, Perihelion Surge front, and route fuel/Sol planner.
import { createDeterministicRandom, euclideanDistance, randBetween, randIntBetween } from './seeded-prng.js';

export const SECTOR_RING_TIERS = [
  { ring: 1, label: 'Ring I: Inner Tideline', yieldMultiplier: 1.0, hazard: 'Surge Origin' },
  { ring: 2, label: 'Ring II: The Glass Rift', yieldMultiplier: 2.2, hazard: 'Ion Shear Squalls' },
  { ring: 3, label: 'Ring III: Aphelion Rim', yieldMultiplier: 3.6, hazard: 'Cryo-Dark & Steles' },
  { ring: 4, label: 'Apex Vault: The Quiet Choir', yieldMultiplier: 5.0, hazard: 'Harmonic Singularity' },
];

export const WORLD_BIOMES = [
  {
    kind: 'ringed_jovian',
    typeLabel: 'Banded Vortex Gas Giant',
    baseColor: '#c98e42',
    bandColor: '#245f73',
    secondaryBand: '#8c5332',
    accentColor: '#f0dec0',
    nightGlow: '#3ed0c4',
    skyTop: '#071422',
    skyHorizon: '#2b5468',
    groundPrimary: '#182b3a',
    groundSecondary: '#2d5166',
    strataColor: '#234254',
    hasRings: true,
    fuelRichness: 28,
    coreRichness: 2,
  },
  {
    kind: 'cryo_brine',
    typeLabel: 'Subsurface Cryo-Ocean Moon',
    baseColor: '#379fb5',
    bandColor: '#194d66',
    secondaryBand: '#64d2de',
    accentColor: '#b5faf2',
    nightGlow: '#5cf2e8',
    skyTop: '#06111e',
    skyHorizon: '#184e63',
    groundPrimary: '#132f3d',
    groundSecondary: '#296578',
    strataColor: '#1d4d5e',
    hasRings: false,
    fuelRichness: 34,
    coreRichness: 2,
  },
  {
    kind: 'tidal_magma',
    typeLabel: 'Volcanic Basalt Caldera',
    baseColor: '#4f3532',
    bandColor: '#8f3322',
    secondaryBand: '#2b1d1d',
    accentColor: '#f77948',
    nightGlow: '#ff6a33',
    skyTop: '#170a0c',
    skyHorizon: '#572219',
    groundPrimary: '#241516',
    groundSecondary: '#4d251f',
    strataColor: '#3b1c18',
    hasRings: false,
    fuelRichness: 14,
    coreRichness: 3,
  },
  {
    kind: 'karst_biosphere',
    typeLabel: 'Bioluminescent Spore Archipelago',
    baseColor: '#287a6d',
    bandColor: '#1c4d59',
    secondaryBand: '#c49a3d',
    accentColor: '#82edb8',
    nightGlow: '#6df0b2',
    skyTop: '#07191c',
    skyHorizon: '#1f5450',
    groundPrimary: '#143330',
    groundSecondary: '#275951',
    strataColor: '#1e453f',
    hasRings: false,
    fuelRichness: 22,
    coreRichness: 2,
  },
  {
    kind: 'brass_orrery',
    typeLabel: 'Ancient Brass Orrery World',
    baseColor: '#8f6f34',
    bandColor: '#233647',
    secondaryBand: '#5e4924',
    accentColor: '#fad275',
    nightGlow: '#f5cb6c',
    skyTop: '#090f19',
    skyHorizon: '#42351e',
    groundPrimary: '#1b212b',
    groundSecondary: '#4a3e26',
    strataColor: '#362e1e',
    hasRings: true,
    fuelRichness: 20,
    coreRichness: 4,
  },
];

const STAR_SYSTEM_BLUEPRINTS = [
  // Ring I: Inner Tideline (6 systems)
  { id: 'meridian-anchorage', name: 'Meridian Anchorage', stem: 'Meridian', ring: 1, chartX: 0, chartY: 0, starColor: '#f7cf78', starType: 'G4 Brass Dwarf', hasDepot: true, stormLevel: 0.0 },
  { id: 'sable-lantern', name: 'Sable Lantern', stem: 'Sable', ring: 1, chartX: 108, chartY: -44, starColor: '#f29e5b', starType: 'K2 Amber Subgiant', hasDepot: false, stormLevel: 0.1 },
  { id: 'verdigris-shoal', name: 'Verdigris Shoal', stem: 'Verdigris', ring: 1, chartX: -98, chartY: -62, starColor: '#7ce0d6', starType: 'A8 Ionized Pair', hasDepot: false, stormLevel: 0.1 },
  { id: 'salt-compass', name: 'Salt Compass', stem: 'Compass', ring: 1, chartX: -84, chartY: 86, starColor: '#f5dfa8', starType: 'F7 Tideline Sun', hasDepot: true, stormLevel: 0.0 },
  { id: 'cinder-bell', name: 'Cinder Bell', stem: 'Cinder', ring: 1, chartX: 92, chartY: 88, starColor: '#ef714c', starType: 'M1 Flare Dwarf', hasDepot: false, stormLevel: 0.18 },
  { id: 'keel-harbor', name: 'Keel Harbor', stem: 'Harbor', ring: 1, chartX: 8, chartY: -112, starColor: '#ffe09e', starType: 'G1 Relay Star', hasDepot: false, stormLevel: 0.08 },

  // Ring II: The Glass Rift (9 systems)
  { id: 'prism-narrows', name: 'Prism Narrows', stem: 'Prism', ring: 2, chartX: 205, chartY: -86, starColor: '#6ad9e8', starType: 'B9 Refracting Star', hasDepot: false, stormLevel: 0.42 },
  { id: 'ochre-gyre', name: 'Ochre Gyre', stem: 'Ochre', ring: 2, chartX: 72, chartY: -206, starColor: '#e8aa46', starType: 'K0 Dust Giant', hasDepot: true, stormLevel: 0.32 },
  { id: 'halide-trench', name: 'Halide Trench', stem: 'Halide', ring: 2, chartX: -214, chartY: -28, starColor: '#8ae8dc', starType: 'Teal Subdwarf', hasDepot: false, stormLevel: 0.48 },
  { id: 'basalt-organ', name: 'Basalt Organ', stem: 'Basalt', ring: 2, chartX: -172, chartY: 146, starColor: '#ee6a47', starType: 'Tidal Binary', hasDepot: false, stormLevel: 0.52 },
  { id: 'gilded-wake', name: 'Gilded Wake', stem: 'Gilded', ring: 2, chartX: 186, chartY: 138, starColor: '#f4c768', starType: 'F3 Corona Beacon', hasDepot: true, stormLevel: 0.34 },
  { id: 'glass-cabal', name: 'Glass Astrolabe', stem: 'Astrolabe', ring: 2, chartX: -98, chartY: -196, starColor: '#9be8ff', starType: 'A3 Shell Star', hasDepot: false, stormLevel: 0.44 },
  { id: 'brine-siphon', name: 'Brine Siphon', stem: 'Siphon', ring: 2, chartX: -8, chartY: 218, starColor: '#76dec8', starType: 'Cryo-Plume Binary', hasDepot: false, stormLevel: 0.40 },
  { id: 'amber-doldrums', name: 'Amber Doldrums', stem: 'Amber', ring: 2, chartX: 224, chartY: 24, starColor: '#f2b25c', starType: 'Dust-Veiled K4', hasDepot: false, stormLevel: 0.38 },
  { id: 'vesper-anvil', name: 'Vesper Anvil', stem: 'Vesper', ring: 2, chartX: -196, chartY: -132, starColor: '#e88364', starType: 'Magnetar Remnant', hasDepot: true, stormLevel: 0.46 },

  // Ring III: Aphelion Rim (8 systems, 3 hold Wayfinder Steles)
  { id: 'first-canticle', name: 'Canticle Reach', stem: 'Canticle', ring: 3, chartX: 332, chartY: -22, starColor: '#f7d888', starType: 'Relic Resonator Sun', hasDepot: false, stormLevel: 0.66, steleIndex: 1 },
  { id: 'frost-astrolabe', name: 'Frost Sextant', stem: 'Sextant', ring: 3, chartX: -124, chartY: -312, starColor: '#66e3d8', starType: 'Cryo-Pulsar Twin', hasDepot: false, stormLevel: 0.72, steleIndex: 2 },
  { id: 'obsidian-keel', name: 'Obsidian Spire', stem: 'Obsidian', ring: 3, chartX: -332, chartY: 88, starColor: '#f06b49', starType: 'Eclipsing Magnetar', hasDepot: false, stormLevel: 0.76, steleIndex: 3 },
  { id: 'mycelia-shelf', name: 'Mycelia Atoll', stem: 'Mycelia', ring: 3, chartX: 118, chartY: 308, starColor: '#80e6b8', starType: 'Spore-Lit K-Star', hasDepot: false, stormLevel: 0.58 },
  { id: 'aphelion-watch', name: 'Aphelion Watch', stem: 'Aphelion', ring: 3, chartX: 256, chartY: -228, starColor: '#e8b658', starType: 'Perimeter Beacon', hasDepot: true, stormLevel: 0.60 },
  { id: 'nadir-lantern', name: 'Nadir Lantern', stem: 'Nadir', ring: 3, chartX: -286, chartY: -206, starColor: '#98e0f5', starType: 'Pale White Dwarf', hasDepot: false, stormLevel: 0.68 },
  { id: 'pelagic-crown', name: 'Pelagic Crown', stem: 'Pelagic', ring: 3, chartX: 288, chartY: 196, starColor: '#76e8c7', starType: 'Ringed Protostar', hasDepot: false, stormLevel: 0.62 },
  { id: 'solstice-gate', name: 'Solstice Gate', stem: 'Solstice', ring: 3, chartX: -198, chartY: 276, starColor: '#f5be62', starType: 'Tidal Anchor Star', hasDepot: true, stormLevel: 0.64 },

  // Ring IV: Hidden 24th System (Apex Singularity unlocked by 3 Wayfinder Steles)
  { id: 'the-quiet-choir', name: 'The Quiet Choir', stem: 'Choir', ring: 4, chartX: -358, chartY: -284, starColor: '#fff2c6', starType: 'Harmonic Triangulation Core', hasDepot: true, stormLevel: 0.2, hidden: true, isApex: true },
];

const ROMAN_NUMERALS = ['Prime', 'II', 'III', 'IV'];
const SITE_CATALOG = {
  ringed_jovian: ['Cassini Shepherd Relay', 'Ammonia Vortex Skimmer', 'Ring-Ice Cryo Spire'],
  cryo_brine: ['Europa Brine Geyser', 'Abyssal Vent Chimneys', 'Frozen Leviathan Keel'],
  tidal_magma: ['Obsidian Magma Conduit', 'Isotope Caldera Vault', 'Sulfur Glass Pillar'],
  karst_biosphere: ['Bioluminescent Cenote', 'Calcified Coral Spire', 'Symbiont Spore Grove'],
  brass_orrery: ['Sunken Astrolabe Orrery', 'Harmonic Tuning Monolith', 'Chronometer Sarcophagus'],
};

export function generateGlassShoalsAtlas(seed) {
  const rng = createDeterministicRandom(seed ^ 0x51a7f00d);

  const systems = STAR_SYSTEM_BLUEPRINTS.map((spec, sysIdx) => {
    const planetCount = 4;
    const planets = [];
    for (let p = 0; p < planetCount; p += 1) {
      const orbitRadius = 265 + p * 185 + randBetween(rng, -18, 22);
      const orbitAngle = randBetween(rng, 0, Math.PI * 2);
      const orbitSpeed = (0.085 / Math.pow(1 + p * 0.5, 1.15)) * (p % 2 === 0 ? 1 : -1);

      let archetype = WORLD_BIOMES[(sysIdx + p) % WORLD_BIOMES.length];
      const holdsStele = Boolean(spec.steleIndex && p === planetCount - 1);
      if (holdsStele || (spec.isApex && p === planetCount - 1)) {
        archetype = WORLD_BIOMES[4];
      } else if (p === 0 && sysIdx % 2 === 1) {
        archetype = WORLD_BIOMES[0];
      }

      const radius = archetype.kind === 'ringed_jovian'
        ? randBetween(rng, 44, 54)
        : archetype.kind === 'brass_orrery'
          ? randBetween(rng, 36, 44)
          : randBetween(rng, 28, 38);

      const tierMult = SECTOR_RING_TIERS[spec.ring - 1].yieldMultiplier;
      const pool = SITE_CATALOG[archetype.kind];
      const siteName = holdsStele
        ? `Wayfinder Stele ${['I', 'II', 'III'][spec.steleIndex - 1]}`
        : spec.isApex && p === planetCount - 1
          ? 'Choir Resonance Engine'
          : pool[(sysIdx + p) % pool.length];

      planets.push({
        id: `${spec.id}-p${p + 1}`,
        name: `${spec.stem} ${ROMAN_NUMERALS[p]}`,
        archetype,
        radius,
        mass: radius * radius * 23,
        orbitRadius,
        orbitAngle,
        orbitSpeed,
        x: Math.cos(orbitAngle) * orbitRadius,
        y: Math.sin(orbitAngle) * orbitRadius,
        hasRings: archetype.hasRings || p === 1 && sysIdx % 3 === 0,
        ringTilt: randBetween(rng, -0.42, 0.42),
        moonCount: archetype.kind === 'ringed_jovian' ? 3 : p % 2 === 1 ? 1 : 0,
        scanned: sysIdx === 0 && p <= 1,
        landed: false,
        excavated: false,
        holdsStele: holdsStele ? spec.steleIndex : 0,
        holdsApexCore: Boolean(spec.isApex && p === planetCount - 1),
        fuelYield: Math.round(archetype.fuelRichness * (0.9 + 0.25 * spec.ring)),
        coreYield: archetype.coreRichness + (spec.ring >= 3 ? 1 : 0),
        dataYield: Math.round((110 + p * 38) * tierMult),
        siteName,
        textureSeed: (seed + sysIdx * 1103 + p * 257) >>> 0,
        surfaceSeed: (seed + sysIdx * 977 + p * 131) >>> 0,
      });
    }

    const shoals = [0, 1].map((idx) => {
      const ang = randBetween(rng, 0, Math.PI * 2);
      const dist = randBetween(rng, 320, 760);
      return {
        x: Math.cos(ang) * dist,
        y: Math.sin(ang) * dist,
        radius: randBetween(rng, 145, 210),
        hue: idx === 0 ? 'teal' : 'amber',
      };
    });

    // Asteroid shard belt + Brass Relay Derelict in every system for rich spatial landmarks
    const beltRadius = 455 + (sysIdx % 3) * 85;
    const beltRocks = [];
    const rockCount = 46;
    for (let r = 0; r < rockCount; r += 1) {
      const a = (r / rockCount) * Math.PI * 2 + randBetween(rng, -0.05, 0.05);
      const radJitter = beltRadius + randBetween(rng, -26, 26);
      beltRocks.push({
        angle: a,
        dist: radJitter,
        size: randBetween(rng, 2.2, 6.2),
        ice: r % 3 === 0,
      });
    }

    const derelictAngle = randBetween(rng, 0, Math.PI * 2);
    const derelict = {
      id: `${spec.id}-derelict`,
      name: `${spec.stem} Brass Relay Wreck`,
      x: Math.cos(derelictAngle) * 340,
      y: Math.sin(derelictAngle) * 340,
      salvaged: false,
      fuelBonus: 18,
      dataBonus: Math.round(85 * SECTOR_RING_TIERS[spec.ring - 1].yieldMultiplier),
    };

    return {
      ...spec,
      starRadius: spec.isApex ? 76 : randBetween(rng, 56, 68),
      visited: sysIdx === 0,
      charted: spec.ring === 1 || (spec.ring === 2 && sysIdx % 2 === 0),
      unlocked: !spec.hidden,
      planets,
      shoals,
      beltRadius,
      beltRocks,
      derelict,
    };
  });

  const jumpLinks = [];
  for (let i = 0; i < systems.length; i += 1) {
    for (let j = i + 1; j < systems.length; j += 1) {
      const d = euclideanDistance(systems[i].chartX, systems[i].chartY, systems[j].chartX, systems[j].chartY);
      if (d <= 215) {
        jumpLinks.push([systems[i].id, systems[j].id, d]);
      }
    }
  }

  return { systems, jumpLinks };
}

export function computePerihelionSurgeRadius(solsElapsed, maxSols) {
  // Expanding solar surge wave across chart coordinates (0..310) making inner-ring lingering risky!
  return Math.min(315, 26 + (solsElapsed / maxSols) * 285);
}

export function stepSystemCelestialOrbits(system, dt) {
  for (const planet of system.planets) {
    planet.orbitAngle += planet.orbitSpeed * dt;
    planet.x = Math.cos(planet.orbitAngle) * planet.orbitRadius;
    planet.y = Math.sin(planet.orbitAngle) * planet.orbitRadius;
  }
}

export function evaluateRouteFuelAndSolTradeoff(fromSys, toSys, vesselStats, surgeRadius = 0) {
  if (!fromSys || !toSys || fromSys.id === toSys.id) {
    return { distanceLy: 0, fuelCost: 0, solCost: 0, stormDamage: 0, inRange: false, insideSurge: false };
  }
  const rawDist = euclideanDistance(fromSys.chartX, fromSys.chartY, toSys.chartX, toSys.chartY);
  const distanceLy = +(rawDist / 13.5).toFixed(1);
  const baseFuel = 7 + rawDist * 0.13;
  const fuelCost = Math.max(4, Math.round(baseFuel * vesselStats.jumpFuelMultiplier));
  const solCost = +((0.95 + rawDist * 0.016) * vesselStats.jumpSolMultiplier).toFixed(1);

  const targetRad = Math.hypot(toSys.chartX, toSys.chartY);
  const insideSurge = targetRad < surgeRadius;
  const rawStorm = Math.max(0, (toSys.stormLevel - 0.22) * 22) + (insideSurge ? 16 : 0);
  const stormDamage = Math.round(rawStorm * (1 - vesselStats.stormShielding));
  const maxJumpDist = 285;

  return {
    distanceLy,
    fuelCost,
    solCost,
    stormDamage,
    inRange: rawDist <= maxJumpDist || Boolean(toSys.isApex),
    insideSurge,
  };
}

export function computeSafeReturnEnvelope(atlas, targetSys, fuelAfterJump, vesselStats) {
  if (targetSys.hasDepot) {
    return { safe: fuelAfterJump >= 0, nearestDepotName: targetSys.name, depotFuelNeeded: 0 };
  }
  let bestCost = Infinity;
  let nearestDepotName = 'Meridian Anchorage';
  for (const sys of atlas.systems) {
    if (!sys.unlocked || !sys.hasDepot) continue;
    const leg = evaluateRouteFuelAndSolTradeoff(targetSys, sys, vesselStats, 0);
    if (leg.fuelCost < bestCost) {
      bestCost = leg.fuelCost;
      nearestDepotName = sys.name;
    }
  }
  return {
    safe: fuelAfterJump >= bestCost,
    nearestDepotName,
    depotFuelNeeded: bestCost,
  };
}

export function unlockQuietChoirApex(atlas) {
  const apex = atlas.systems.find((s) => s.isApex);
  if (apex && !apex.unlocked) {
    apex.unlocked = true;
    apex.charted = true;
    return apex;
  }
  return null;
}
