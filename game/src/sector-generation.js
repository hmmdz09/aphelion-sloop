// Procedural 16-system Glass Shoals atlas across 3 concentric depth rings plus the hidden 16th Apex system.
import { createSeededRandom, distHypot, randomInt, randomRange } from './seeded-rng.js';

export const RING_TIERS = [
  { ring: 1, label: 'Ring I: Inner Tideline', yieldMultiplier: 1.0, hazard: 'Calm Magnetosphere' },
  { ring: 2, label: 'Ring II: The Glass Rift', yieldMultiplier: 2.1, hazard: 'Ion Shear Squalls' },
  { ring: 3, label: 'Ring III: Aphelion Rim', yieldMultiplier: 3.4, hazard: 'Deep Cryo-Dark & Flare Eddies' },
  { ring: 4, label: 'Apex Vault: The Quiet Choir', yieldMultiplier: 5.0, hazard: 'Harmonic Singularity Well' },
];

const BIOME_ARCHETYPES = [
  {
    kind: 'ringed_jovian',
    typeLabel: 'Banded Gas Giant & Ice Moon',
    baseColor: '#c9934b',
    bandColor: '#2d6e7e',
    accentColor: '#e9d8b4',
    skyTop: '#081523',
    skyHorizon: '#2a4d5e',
    groundPrimary: '#1d3240',
    groundSecondary: '#315468',
    hasRings: true,
    fuelRichness: 24,
    coreRichness: 1,
  },
  {
    kind: 'cryo_brine',
    typeLabel: 'Fractured Cryo-Brine World',
    baseColor: '#3aa6b9',
    bandColor: '#1a4c63',
    accentColor: '#9ef3eb',
    skyTop: '#06111c',
    skyHorizon: '#164659',
    groundPrimary: '#153443',
    groundSecondary: '#2d6c7f',
    hasRings: false,
    fuelRichness: 30,
    coreRichness: 2,
  },
  {
    kind: 'tidal_magma',
    typeLabel: 'Tidal Basalt & Magma Cinder',
    baseColor: '#4c3835',
    bandColor: '#9e3b26',
    accentColor: '#f27449',
    skyTop: '#160b0c',
    skyHorizon: '#4e2018',
    groundPrimary: '#261818',
    groundSecondary: '#4c2620',
    hasRings: false,
    fuelRichness: 10,
    coreRichness: 3,
  },
  {
    kind: 'karst_biosphere',
    typeLabel: 'Spore-Karst Archipelago',
    baseColor: '#2c786c',
    bandColor: '#d4a243',
    accentColor: '#7be0b8',
    skyTop: '#08181b',
    skyHorizon: '#1f4f4c',
    groundPrimary: '#173633',
    groundSecondary: '#295d54',
    hasRings: false,
    fuelRichness: 18,
    coreRichness: 2,
  },
  {
    kind: 'brass_monolith',
    typeLabel: 'Astrolabe Relic Shard',
    baseColor: '#8d6e35',
    bandColor: '#223344',
    accentColor: '#f5cb6c',
    skyTop: '#090f18',
    skyHorizon: '#3a2f1d',
    groundPrimary: '#1d222b',
    groundSecondary: '#473c26',
    hasRings: true,
    fuelRichness: 16,
    coreRichness: 4,
  },
];

const SYSTEM_SPECS = [
  // Ring 1: Inner Tideline (5 systems)
  { id: 'meridian-anchorage', name: 'Meridian Anchorage', ring: 1, chartX: 0, chartY: 0, starColor: '#f6cf7a', starType: 'G4 Brass Dwarf', hasDepot: true, stormLevel: 0 },
  { id: 'sable-lantern', name: 'Sable Lantern', ring: 1, chartX: 118, chartY: -46, starColor: '#f29e5b', starType: 'K2 Amber Subgiant', hasDepot: false, stormLevel: 0.1 },
  { id: 'verdigris-shoal', name: 'Verdigris Shoal', ring: 1, chartX: -108, chartY: -68, starColor: '#7ce0d6', starType: 'A8 Ionized Pair', hasDepot: false, stormLevel: 0.1 },
  { id: 'salt-compass', name: 'Salt Compass', ring: 1, chartX: -94, chartY: 88, starColor: '#f5dfa8', starType: 'F7 Tideline Sun', hasDepot: true, stormLevel: 0 },
  { id: 'cinder-bell', name: 'Cinder Bell', ring: 1, chartX: 98, chartY: 94, starColor: '#ef714c', starType: 'M1 Flare Dwarf', hasDepot: false, stormLevel: 0.2 },

  // Ring 2: The Glass Rift (5 systems)
  { id: 'prism-narrows', name: 'Prism Narrows', ring: 2, chartX: 215, chartY: -98, starColor: '#6ad9e8', starType: 'B9 Refracting Star', hasDepot: false, stormLevel: 0.45 },
  { id: 'ochre-gyre', name: 'Ochre Gyre', ring: 2, chartX: 18, chartY: -218, starColor: '#e8aa46', starType: 'K0 Dust-Ringed Giant', hasDepot: true, stormLevel: 0.35 },
  { id: 'halide-reach', name: 'Halide Trenches', ring: 2, chartX: -222, chartY: -42, starColor: '#8ae8dc', starType: 'White-Teal Subdwarf', hasDepot: false, stormLevel: 0.5 },
  { id: 'basalt-organ', name: 'Basalt Organ', ring: 2, chartX: -182, chartY: 168, starColor: '#ee6a47', starType: 'Tidal Binary', hasDepot: false, stormLevel: 0.55 },
  { id: 'gilded-wake', name: 'Gilded Wake', ring: 2, chartX: 196, chartY: 162, starColor: '#f4c768', starType: 'F3 Corona Beacon', hasDepot: true, stormLevel: 0.35 },

  // Ring 3: Aphelion Rim (5 systems, 3 carry Wayfinder Steles!)
  { id: 'first-canticle', name: 'First Canticle', ring: 3, chartX: 332, chartY: -18, starColor: '#f7d888', starType: 'Relic Resonator Sun', hasDepot: false, stormLevel: 0.7, steleIndex: 1 },
  { id: 'frost-astrolabe', name: 'Frost Astrolabe', ring: 3, chartX: -115, chartY: -316, starColor: '#66e3d8', starType: 'Cryo-Pulsar Twin', hasDepot: false, stormLevel: 0.75, steleIndex: 2 },
  { id: 'obsidian-keel', name: 'Obsidian Keel', ring: 3, chartX: -335, chartY: 96, starColor: '#f06b49', starType: 'Eclipsing Magnetar', hasDepot: false, stormLevel: 0.8, steleIndex: 3 },
  { id: 'mycelia-shelf', name: 'Mycelia Shelf', ring: 3, chartX: 112, chartY: 312, starColor: '#80e6b8', starType: 'Bioluminescent K-Star', hasDepot: false, stormLevel: 0.6 },
  { id: 'aphelion-watch', name: 'Aphelion Watch', ring: 3, chartX: 258, chartY: -252, starColor: '#e8b658', starType: 'Outer Perimeter Beacon', hasDepot: true, stormLevel: 0.65 },

  // Ring 4: Hidden 16th Apex System (unlocked by finding all 3 Wayfinder Steles)
  { id: 'the-quiet-choir', name: 'The Quiet Choir', ring: 4, chartX: -348, chartY: -268, starColor: '#fff0c2', starType: 'Harmonic Triangulation Core', hasDepot: true, stormLevel: 0.25, hidden: true, isApex: true },
];

const PLANET_SUFFIXES = ['Prime', 'II', 'III', 'IV', 'V', 'Minor', 'B'];
const SITE_TITLES = {
  ringed_jovian: ['Shepherd Ice Spire', 'Ammonia Cloud Skimmer', 'Cassini Relay Buoy'],
  cryo_brine: ['Subsurface Brine Geyser', 'Thermal Vent Colony', 'Frozen Leviathan Rib'],
  tidal_magma: ['Obsidian Flux Chimney', 'Isotope Lava Conduit', 'Sulfur Glass Caldera'],
  karst_biosphere: ['Luminous Spore Cenote', 'Calcified Coral Arch', 'Symbiont Canopy Tower'],
  brass_monolith: ['Sunken Astrolabe Vault', 'Harmonic Tuning Pylon', 'Chronometer Sarcophagus'],
};

export function generateSectorAtlas(seed) {
  const rng = createSeededRandom(seed ^ 0x51a7f00d);
  const systems = SYSTEM_SPECS.map((spec, sysIdx) => {
    const planetCount = spec.isApex ? 4 : randomInt(rng, 3, 4);
    const planets = [];
    for (let p = 0; p < planetCount; p += 1) {
      const orbitRadius = 310 + p * 235 + randomRange(rng, -24, 32);
      const orbitAngle = randomRange(rng, 0, Math.PI * 2);
      const orbitSpeed = (0.09 / Math.pow(1 + p * 0.55, 1.2)) * (p % 2 === 0 ? 1 : -1);
      let archetype = BIOME_ARCHETYPES[(sysIdx * 2 + p) % BIOME_ARCHETYPES.length];
      const holdsStele = Boolean(spec.steleIndex && p === planetCount - 1);
      if (holdsStele || (spec.isApex && p === planetCount - 1)) {
        archetype = BIOME_ARCHETYPES[4]; // brass_monolith
      }

      const radius = archetype.kind === 'ringed_jovian'
        ? randomRange(rng, 44, 56)
        : randomRange(rng, 26, 39);

      const tierMult = RING_TIERS[spec.ring - 1].yieldMultiplier;
      const sitePool = SITE_TITLES[archetype.kind];
      const siteName = holdsStele
        ? `Wayfinder Stele ${['I', 'II', 'III'][spec.steleIndex - 1]}`
        : spec.isApex && p === planetCount - 1
          ? 'Choir Resonance Engine'
          : sitePool[(sysIdx + p) % sitePool.length];

      const stemWords = spec.name.split(' ');
      const worldStem = stemWords[0] === 'First' || stemWords[0] === 'The'
        ? stemWords[stemWords.length - 1]
        : stemWords[0];

      planets.push({
        id: `${spec.id}-p${p + 1}`,
        name: `${worldStem} ${PLANET_SUFFIXES[p]}`,
        archetype,
        radius,
        mass: radius * radius * 22,
        orbitRadius,
        orbitAngle,
        orbitSpeed,
        x: Math.cos(orbitAngle) * orbitRadius,
        y: Math.sin(orbitAngle) * orbitRadius,
        hasRings: archetype.hasRings,
        ringTilt: randomRange(rng, -0.45, 0.45),
        moonCount: archetype.kind === 'ringed_jovian' ? 2 : p % 2 === 1 ? 1 : 0,
        scanned: sysIdx === 0 && p === 0,
        landed: false,
        excavated: false,
        holdsStele: spec.steleIndex && p === planetCount - 1 ? spec.steleIndex : 0,
        holdsApexCore: Boolean(spec.isApex && p === planetCount - 1),
        fuelYield: Math.round(archetype.fuelRichness * (0.85 + 0.25 * spec.ring)),
        coreYield: archetype.coreRichness + (spec.ring >= 3 ? 1 : 0),
        dataYield: Math.round((95 + p * 35) * tierMult),
        siteName,
        surfaceSeed: (seed + sysIdx * 977 + p * 131) >>> 0,
      });
    }

    // Add 2 nebula shoal pockets per system where the scoop can skim propellant
    const shoals = [0, 1].map((idx) => {
      const ang = randomRange(rng, 0, Math.PI * 2);
      const dist = randomRange(rng, 380, 920);
      return {
        x: Math.cos(ang) * dist,
        y: Math.sin(ang) * dist,
        radius: randomRange(rng, 130, 195),
        hue: idx === 0 ? 'teal' : 'amber',
      };
    });

    return {
      ...spec,
      starRadius: spec.isApex ? 74 : randomRange(rng, 54, 68),
      visited: sysIdx === 0,
      charted: spec.ring === 1,
      unlocked: !spec.hidden,
      planets,
      shoals,
    };
  });

  // Connect nearby systems into navigable astrolabe lanes plus open long-range jumps
  const jumpLinks = [];
  for (let i = 0; i < systems.length; i += 1) {
    for (let j = i + 1; j < systems.length; j += 1) {
      const d = distHypot(systems[i].chartX, systems[i].chartY, systems[j].chartX, systems[j].chartY);
      if (d <= 255) {
        jumpLinks.push([systems[i].id, systems[j].id, d]);
      }
    }
  }

  return { systems, jumpLinks };
}

export function advanceSystemOrbits(system, dt) {
  for (const planet of system.planets) {
    planet.orbitAngle += planet.orbitSpeed * dt;
    planet.x = Math.cos(planet.orbitAngle) * planet.orbitRadius;
    planet.y = Math.sin(planet.orbitAngle) * planet.orbitRadius;
  }
}

export function computeJumpRouteCost(fromSys, toSys, vesselStats) {
  const rawDist = distHypot(fromSys.chartX, fromSys.chartY, fromSys.id === toSys.id ? 0 : toSys.chartX, fromSys.id === toSys.id ? 0 : toSys.chartY);
  if (fromSys.id === toSys.id) {
    return { distanceLy: 0, fuelCost: 0, solCost: 0, stormDamage: 0, inRange: false };
  }
  const distanceLy = +(rawDist / 14).toFixed(1);
  const baseFuel = 8 + rawDist * 0.135;
  const fuelCost = Math.max(4, Math.round(baseFuel * vesselStats.jumpFuelMultiplier));
  const solCost = +((1.1 + rawDist * 0.017) * vesselStats.jumpSolMultiplier).toFixed(1);
  const rawStorm = Math.max(0, (toSys.stormLevel - 0.25) * 22);
  const stormDamage = Math.round(rawStorm * (1 - vesselStats.stormShielding));
  const maxJumpDist = 295;
  return {
    distanceLy,
    fuelCost,
    solCost,
    stormDamage,
    inRange: rawDist <= maxJumpDist || toSys.isApex,
  };
}

export function unlockHiddenApexSystem(atlas) {
  const apex = atlas.systems.find((s) => s.isApex);
  if (apex && !apex.unlocked) {
    apex.unlocked = true;
    apex.charted = true;
    return apex;
  }
  return null;
}
